import { Role } from "@prisma/client";
import { requirePageSession } from "@/lib/auth-helpers";
import {
  buildTimeLeftLabel,
  getAndSyncMemberAssignments,
} from "@/lib/member-assignments";
import { formatKarachiDateTime } from "@/lib/time";
import {
  MemberTasksList,
  type MemberTaskItem,
} from "@/components/member-tasks-list";

export default async function MemberTasksPage() {
  const user = await requirePageSession();
  if (user.role !== Role.MEMBER) {
    return null;
  }

  const { evaluated } = await getAndSyncMemberAssignments({
    userId: user.id,
    userIsActive: user.isActive,
  });

  const items: MemberTaskItem[] = evaluated.map(({ assignment, timing }) => ({
    assignmentId: assignment.id,
    title: assignment.task.title,
    description: assignment.task.description,
    category: assignment.task.category,
    status: timing.status,
    isOverdue: timing.isOverdue,
    canSubmit: timing.canSubmit,
    isExtended: Boolean(assignment.extendedDueDate),
    effectiveDeadlineLabel: formatKarachiDateTime(timing.effectiveDeadline),
    onTimeCutoffLabel: formatKarachiDateTime(timing.onTimeCutoff),
    missedCutoffLabel: formatKarachiDateTime(timing.missedCutoff),
    timeLeftLabel: buildTimeLeftLabel(timing),
    submittedAtLabel: assignment.submittedAt
      ? formatKarachiDateTime(assignment.submittedAt)
      : null,
    note: assignment.note,
    proofUrl: assignment.proofUrl,
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">My Tasks</h1>
        <p className="text-sm text-muted-foreground">
          View your assigned tasks, deadlines in Pakistan time (Asia/Karachi),
          and submit proof of work before the cutoff.
        </p>
      </div>

      <MemberTasksList items={items} />
    </div>
  );
}
