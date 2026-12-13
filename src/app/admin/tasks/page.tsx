import { Role } from "@prisma/client";
import { requireAdminPage } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { getSystemSettings } from "@/lib/settings";
import { calculateAssignmentStatus } from "@/lib/task-status";
import {
  formatKarachiDateTime,
  formatKarachiDateTimeInput,
} from "@/lib/time";
import {
  TasksAdminManager,
  type AdminTaskItem,
} from "@/components/tasks-admin-manager";

export default async function AdminTasksPage() {
  const admin = await requireAdminPage();
  if (!admin) {
    return null;
  }

  const now = new Date();
  const [settings, activeMembers, rawTasks] = await Promise.all([
    getSystemSettings(),
    prisma.user.findMany({
      where: { role: Role.MEMBER, isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true, email: true },
    }),
    prisma.task.findMany({
      where: { deletedAt: null },
      orderBy: [{ dueDate: "asc" }, { createdAt: "desc" }],
      include: {
        assignments: {
          orderBy: { user: { name: "asc" } },
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
                isActive: true,
              },
            },
          },
        },
      },
    }),
  ]);

  const tasks: AdminTaskItem[] = rawTasks.map((task) => ({
    id: task.id,
    title: task.title,
    description: task.description,
    category: task.category,
    dueDateLabel: formatKarachiDateTime(task.dueDate),
    dueDateInput: formatKarachiDateTimeInput(task.dueDate),
    graceMinutes: task.graceMinutes,
    customLatePenalty: task.customLatePenalty,
    customMissedPenalty: task.customMissedPenalty,
    assignments: task.assignments.map((assignment) => {
      const timing = calculateAssignmentStatus({
        dueDate: task.dueDate,
        extendedDueDate: assignment.extendedDueDate,
        taskGraceMinutes: task.graceMinutes,
        defaultGraceMinutes: settings.defaultGraceMinutes,
        lateWindowHours: settings.lateWindowHours,
        submittedAt: assignment.submittedAt,
        storedStatus: assignment.status,
        now,
      });

      return {
        id: assignment.id,
        userId: assignment.user.id,
        userName: assignment.user.name,
        userEmail: assignment.user.email,
        userIsActive: assignment.user.isActive,
        status: timing.status,
        isOverdue: timing.isOverdue,
        isExtended: Boolean(assignment.extendedDueDate),
        effectiveDeadlineLabel: formatKarachiDateTime(timing.effectiveDeadline),
        effectiveDeadlineInput: formatKarachiDateTimeInput(
          timing.effectiveDeadline
        ),
        onTimeCutoffLabel: formatKarachiDateTime(timing.onTimeCutoff),
        missedCutoffLabel: formatKarachiDateTime(timing.missedCutoff),
        submittedAtLabel: assignment.submittedAt
          ? formatKarachiDateTime(assignment.submittedAt)
          : null,
        note: assignment.note,
        proofUrl: assignment.proofUrl,
        adminNote: assignment.adminNote,
      };
    }),
  }));

  const defaultDueDate = new Date(now.getTime() + 24 * 3_600_000);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Task Management</h1>
        <p className="text-sm text-muted-foreground">
          Create tasks, assign active members, set custom grace/penalties,
          reassign pending assignments, extend deadlines, or soft-delete tasks.
        </p>
      </div>

      <TasksAdminManager
        tasks={tasks}
        activeMembers={activeMembers}
        settings={{
          defaultGraceMinutes: settings.defaultGraceMinutes,
          defaultLatePenalty: settings.defaultLatePenalty,
          defaultMissedPenalty: settings.defaultMissedPenalty,
          lateWindowHours: settings.lateWindowHours,
          penaltyUnit: settings.penaltyUnit,
        }}
        defaultDueDateInput={formatKarachiDateTimeInput(defaultDueDate)}
      />
    </div>
  );
}
