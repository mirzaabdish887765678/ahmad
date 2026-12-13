import { Role } from "@prisma/client";
import { requireAdminPage } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import type { ReportAssignmentRow, ReportPenaltyRow } from "@/lib/reports";
import { getSystemSettings } from "@/lib/settings";
import { calculateAssignmentStatus } from "@/lib/task-status";
import { formatKarachiDateKey } from "@/lib/time";
import {
  ReportsDashboard,
  type ReportMemberOption,
} from "@/components/reports-dashboard";

export default async function AdminReportsPage() {
  const admin = await requireAdminPage();
  if (!admin) {
    return null;
  }

  const now = new Date();
  const [settings, members, rawAssignments, rawPenalties] = await Promise.all([
    getSystemSettings(),
    prisma.user.findMany({
      where: { role: Role.MEMBER },
      orderBy: { name: "asc" },
      select: { id: true, name: true, email: true },
    }),
    prisma.taskAssignment.findMany({
      where: { task: { deletedAt: null } },
      include: {
        task: {
          select: {
            id: true,
            category: true,
            dueDate: true,
            graceMinutes: true,
          },
        },
        user: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    }),
    prisma.penalty.findMany({
      include: {
        assignment: {
          select: {
            extendedDueDate: true,
            task: {
              select: {
                category: true,
                dueDate: true,
              },
            },
          },
        },
      },
    }),
  ]);

  const assignmentRows: ReportAssignmentRow[] = rawAssignments.map((a) => {
    const timing = calculateAssignmentStatus({
      dueDate: a.task.dueDate,
      extendedDueDate: a.extendedDueDate,
      taskGraceMinutes: a.task.graceMinutes,
      defaultGraceMinutes: settings.defaultGraceMinutes,
      lateWindowHours: settings.lateWindowHours,
      submittedAt: a.submittedAt,
      storedStatus: a.status,
      now,
    });

    return {
      id: a.id,
      userId: a.user.id,
      userName: a.user.name,
      category: a.task.category,
      status: timing.status,
      isOverdue: timing.isOverdue,
      dueDateKey: formatKarachiDateKey(timing.effectiveDeadline),
    };
  });

  const penaltyRows: ReportPenaltyRow[] = rawPenalties.map((p) => {
    const createdDateKey = formatKarachiDateKey(p.createdAt);
    const effectiveDue =
      p.assignment?.extendedDueDate ?? p.assignment?.task.dueDate ?? null;
    const filterDateKey = effectiveDue
      ? formatKarachiDateKey(effectiveDue)
      : createdDateKey;

    return {
      id: p.id,
      userId: p.userId,
      category: p.assignment?.task.category ?? null,
      amount: p.amount,
      status: p.status,
      filterDateKey,
      createdDateKey,
    };
  });

  const categories = Array.from(
    new Set(assignmentRows.map((a) => a.category))
  ).sort((a, b) => a.localeCompare(b));

  const memberOptions: ReportMemberOption[] = members.map((m) => ({
    id: m.id,
    name: m.name,
    email: m.email,
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          Analytics &amp; Reports
        </h1>
        <p className="text-sm text-muted-foreground">
          Team completion rates, punctuality trends, and penalty breakdowns
          across dates, members, and categories (Asia/Karachi).
        </p>
      </div>

      <ReportsDashboard
        assignments={assignmentRows}
        penalties={penaltyRows}
        members={memberOptions}
        categories={categories}
        penaltyUnit={settings.penaltyUnit}
      />
    </div>
  );
}
