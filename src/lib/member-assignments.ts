import { AssignmentStatus } from "@prisma/client";
import { markAssignmentMissedWithPenaltyInTx } from "@/lib/penalty-engine";
import { prisma } from "@/lib/prisma";
import { getSystemSettings } from "@/lib/settings";
import {
  type AssignmentTimingResult,
  calculateAssignmentStatus,
} from "@/lib/task-status";
import { formatDurationCompact } from "@/lib/time";

/**
 * Formats a human-readable countdown / status label for a member's assignment.
 */
export function buildTimeLeftLabel(timing: AssignmentTimingResult): string {
  if (timing.status === AssignmentStatus.ON_TIME) {
    return "Submitted on time";
  }
  if (timing.status === AssignmentStatus.LATE) {
    return "Submitted late";
  }
  if (timing.status === AssignmentStatus.MISSED) {
    return "Missed cutoff passed";
  }
  if (timing.msUntilOnTimeCutoff >= 0) {
    return `${formatDurationCompact(timing.msUntilOnTimeCutoff)} left (on-time)`;
  }
  return `${formatDurationCompact(timing.msUntilMissedCutoff)} left in late window`;
}

/**
 * Loads all active (non-deleted) task assignments for a member, evaluates
 * live statuses with server time, and atomically persists MISSED + automatic
 * penalty for any pending assignment whose missed cutoff has already passed.
 */
export async function getAndSyncMemberAssignments(params: {
  userId: string;
  userIsActive: boolean;
  now?: Date;
}) {
  const serverNow = params.now ?? new Date();
  const [settings, activeRules, assignments] = await Promise.all([
    getSystemSettings(),
    prisma.penaltyRule.findMany({ where: { isActive: true } }),
    prisma.taskAssignment.findMany({
      where: {
        userId: params.userId,
        task: { deletedAt: null },
      },
      orderBy: [{ task: { dueDate: "asc" } }, { createdAt: "desc" }],
      include: {
        task: true,
      },
    }),
  ]);

  const evaluated = assignments.map((assignment) => ({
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
  }));

  // Section 3.3: If a member opens after the missed cutoff before cron runs,
  // persist MISSED immediately and apply the automatic MISSED penalty atomically.
  const newlyMissed = evaluated.filter(
    ({ assignment, timing }) =>
      assignment.status === AssignmentStatus.PENDING &&
      timing.status === AssignmentStatus.MISSED
  );

  if (newlyMissed.length > 0) {
    await prisma.$transaction(async (tx) => {
      for (const { assignment, timing } of newlyMissed) {
        await markAssignmentMissedWithPenaltyInTx(tx, {
          assignmentId: assignment.id,
          userId: params.userId,
          userIsActive: params.userIsActive,
          taskTitle: assignment.task.title,
          hoursLate: timing.hoursLate,
          taskCustomLatePenalty: assignment.task.customLatePenalty,
          taskCustomMissedPenalty: assignment.task.customMissedPenalty,
          settings,
          activeRules,
        });
      }
    });
  }

  return { settings, evaluated, serverNow };
}
