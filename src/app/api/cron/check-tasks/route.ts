import { NextResponse } from "next/server";
import { AssignmentStatus, Role } from "@prisma/client";
import { isAuthorizedCronRequest } from "@/lib/cron-auth";
import { markAssignmentMissedWithPenaltyInTx } from "@/lib/penalty-engine";
import { prisma } from "@/lib/prisma";
import { getSystemSettings } from "@/lib/settings";
import { calculateAssignmentStatus } from "@/lib/task-status";

const CRON_BATCH_LIMIT = 50;
const CANDIDATE_FETCH_LIMIT = 150;

/**
 * External cron endpoint (called hourly by cron-job.org).
 * Protected by `Authorization: Bearer <CRON_SECRET>`.
 * Marks a bounded batch of overdue PENDING assignments as MISSED and creates
 * automatic penalties atomically without duplicates.
 */
export async function GET(request: Request) {
  if (!isAuthorizedCronRequest(request.headers.get("authorization"))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const serverNow = new Date();
  const [settings, activeRules] = await Promise.all([
    getSystemSettings(),
    prisma.penaltyRule.findMany({ where: { isActive: true } }),
  ]);

  // Every overdue assignment has effectiveDeadline < serverNow - lateWindowHours
  // because graceMinutes >= 0.
  const cutoffUpperBound = new Date(
    serverNow.getTime() - settings.lateWindowHours * 3_600_000
  );

  const candidates = await prisma.taskAssignment.findMany({
    where: {
      status: AssignmentStatus.PENDING,
      submittedAt: null,
      task: { deletedAt: null },
      user: { isActive: true, role: Role.MEMBER },
      OR: [
        { extendedDueDate: { lt: cutoffUpperBound } },
        {
          extendedDueDate: null,
          task: { dueDate: { lt: cutoffUpperBound } },
        },
      ],
    },
    orderBy: [{ task: { dueDate: "asc" } }, { createdAt: "asc" }],
    take: CANDIDATE_FETCH_LIMIT,
    include: {
      task: true,
      user: { select: { id: true, isActive: true } },
    },
  });

  const overdue = candidates
    .map((assignment) => ({
      assignment,
      timing: calculateAssignmentStatus({
        dueDate: assignment.task.dueDate,
        extendedDueDate: assignment.extendedDueDate,
        taskGraceMinutes: assignment.task.graceMinutes,
        defaultGraceMinutes: settings.defaultGraceMinutes,
        lateWindowHours: settings.lateWindowHours,
        submittedAt: assignment.submittedAt,
        storedStatus: assignment.status,
        now: serverNow,
      }),
    }))
    .filter(({ timing }) => timing.status === AssignmentStatus.MISSED);

  const batch = overdue.slice(0, CRON_BATCH_LIMIT);
  const hasMore = overdue.length > CRON_BATCH_LIMIT;

  let processed = 0;
  let penaltiesCreated = 0;

  if (batch.length > 0) {
    await prisma.$transaction(
      async (tx) => {
        for (const { assignment, timing } of batch) {
          const outcome = await markAssignmentMissedWithPenaltyInTx(tx, {
            assignmentId: assignment.id,
            userId: assignment.user.id,
            userIsActive: assignment.user.isActive,
            taskTitle: assignment.task.title,
            hoursLate: timing.hoursLate,
            taskCustomLatePenalty: assignment.task.customLatePenalty,
            taskCustomMissedPenalty: assignment.task.customMissedPenalty,
            settings,
            activeRules,
          });

          if (outcome.markedMissed) {
            processed += 1;
            if (outcome.penalty) {
              penaltiesCreated += 1;
            }
          }
        }
      },
      { timeout: 20_000 }
    );
  }

  return NextResponse.json({
    ok: true,
    processed,
    penaltiesCreated,
    hasMore,
  });
}
