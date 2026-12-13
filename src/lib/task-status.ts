import { AssignmentStatus } from "@prisma/client";

export type AssignmentTimingInput = {
  dueDate: Date;
  extendedDueDate: Date | null;
  taskGraceMinutes: number | null;
  defaultGraceMinutes: number;
  lateWindowHours: number;
  submittedAt: Date | null;
  storedStatus?: AssignmentStatus;
  now?: Date;
};

export type AssignmentTimingResult = {
  effectiveDeadline: Date;
  graceMinutes: number;
  onTimeCutoff: Date;
  missedCutoff: Date;
  status: AssignmentStatus;
  isOverdue: boolean;
  canSubmit: boolean;
  msUntilEffectiveDeadline: number;
  msUntilOnTimeCutoff: number;
  msUntilMissedCutoff: number;
  hoursLate: number;
};

/**
 * Single source of truth for TaskPulse assignment cutoffs and statuses (Section 03).
 *
 * Rules:
 * - effectiveDeadline = extendedDueDate ?? dueDate
 * - onTimeCutoff = effectiveDeadline + (taskGraceMinutes ?? defaultGraceMinutes)
 * - missedCutoff = onTimeCutoff + lateWindowHours
 * - Finished stored statuses (ON_TIME, LATE, MISSED) are preserved when rules change.
 * - For PENDING (or unstored) evaluations:
 *   - submittedAt <= onTimeCutoff => ON_TIME
 *   - onTimeCutoff < submittedAt <= missedCutoff => LATE
 *   - submittedAt > missedCutoff => MISSED
 *   - unsubmitted and now > missedCutoff => MISSED
 *   - unsubmitted and now <= missedCutoff => PENDING (isOverdue when now > onTimeCutoff)
 */
export function calculateAssignmentStatus(
  input: AssignmentTimingInput
): AssignmentTimingResult {
  const now = input.now ?? new Date();
  const effectiveDeadline = input.extendedDueDate ?? input.dueDate;
  const graceMinutes = input.taskGraceMinutes ?? input.defaultGraceMinutes;
  const onTimeCutoff = new Date(
    effectiveDeadline.getTime() + graceMinutes * 60_000
  );
  const missedCutoff = new Date(
    onTimeCutoff.getTime() + input.lateWindowHours * 3_600_000
  );

  let status: AssignmentStatus;

  if (input.storedStatus && input.storedStatus !== AssignmentStatus.PENDING) {
    status = input.storedStatus;
  } else if (input.submittedAt) {
    const submittedMs = input.submittedAt.getTime();
    if (submittedMs <= onTimeCutoff.getTime()) {
      status = AssignmentStatus.ON_TIME;
    } else if (submittedMs <= missedCutoff.getTime()) {
      status = AssignmentStatus.LATE;
    } else {
      status = AssignmentStatus.MISSED;
    }
  } else if (now.getTime() > missedCutoff.getTime()) {
    status = AssignmentStatus.MISSED;
  } else {
    status = AssignmentStatus.PENDING;
  }

  const nowMs = now.getTime();
  const isOverdue =
    status === AssignmentStatus.PENDING && nowMs > onTimeCutoff.getTime();
  const canSubmit = status === AssignmentStatus.PENDING;

  const referenceMs = input.submittedAt
    ? input.submittedAt.getTime()
    : nowMs;
  const hoursLate =
    referenceMs > onTimeCutoff.getTime()
      ? (referenceMs - onTimeCutoff.getTime()) / 3_600_000
      : 0;

  return {
    effectiveDeadline,
    graceMinutes,
    onTimeCutoff,
    missedCutoff,
    status,
    isOverdue,
    canSubmit,
    msUntilEffectiveDeadline: effectiveDeadline.getTime() - nowMs,
    msUntilOnTimeCutoff: onTimeCutoff.getTime() - nowMs,
    msUntilMissedCutoff: missedCutoff.getTime() - nowMs,
    hoursLate,
  };
}
