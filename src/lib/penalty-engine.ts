import {
  PenaltyStatus,
  PenaltyType,
  Prisma,
  type Penalty,
  type PenaltyRule,
  type SystemSettings,
} from "@prisma/client";
import { findMatchingLateTier, type TierInterval } from "@/lib/penalty-rules";

export type PenaltyResolutionInput = {
  type: "LATE" | "MISSED";
  hoursLate: number;
  taskCustomLatePenalty: number | null;
  taskCustomMissedPenalty: number | null;
  settings: Pick<
    SystemSettings,
    "defaultLatePenalty" | "defaultMissedPenalty" | "autoPenaltyEnabled"
  >;
  rules: TierInterval[];
};

export type PenaltyResolutionResult = {
  shouldCreate: boolean;
  amount: number;
  source: "DISABLED" | "TASK_CUSTOM" | "TIER_RULE" | "DEFAULT";
};

/**
 * Resolves the automatic penalty amount using PDF Section 4.5 priority rules:
 * - If autoPenaltyEnabled is false: shouldCreate = false
 * - LATE: 1. task customLatePenalty, 2. matching active tier rule, 3. defaultLatePenalty
 * - MISSED: 1. task customMissedPenalty, 2. defaultMissedPenalty
 */
export function resolveAutomaticPenaltyAmount(
  input: PenaltyResolutionInput
): PenaltyResolutionResult {
  if (!input.settings.autoPenaltyEnabled) {
    return { shouldCreate: false, amount: 0, source: "DISABLED" };
  }

  if (input.type === "LATE") {
    if (input.taskCustomLatePenalty !== null) {
      return {
        shouldCreate: input.taskCustomLatePenalty > 0,
        amount: input.taskCustomLatePenalty,
        source: "TASK_CUSTOM",
      };
    }

    const tier = findMatchingLateTier(input.hoursLate, input.rules);
    if (tier) {
      return {
        shouldCreate: tier.amount > 0,
        amount: tier.amount,
        source: "TIER_RULE",
      };
    }

    return {
      shouldCreate: input.settings.defaultLatePenalty > 0,
      amount: input.settings.defaultLatePenalty,
      source: "DEFAULT",
    };
  }

  if (input.taskCustomMissedPenalty !== null) {
    return {
      shouldCreate: input.taskCustomMissedPenalty > 0,
      amount: input.taskCustomMissedPenalty,
      source: "TASK_CUSTOM",
    };
  }

  return {
    shouldCreate: input.settings.defaultMissedPenalty > 0,
    amount: input.settings.defaultMissedPenalty,
    source: "DEFAULT",
  };
}

export type ApplyAutomaticPenaltyParams = {
  assignmentId: string;
  userId: string;
  userIsActive: boolean;
  taskTitle: string;
  type: "LATE" | "MISSED";
  hoursLate: number;
  taskCustomLatePenalty: number | null;
  taskCustomMissedPenalty: number | null;
  settings: Pick<
    SystemSettings,
    "defaultLatePenalty" | "defaultMissedPenalty" | "autoPenaltyEnabled"
  >;
  activeRules: PenaltyRule[];
  updateExistingUnpaid?: boolean;
  updatedById?: string;
};

function buildAutoPenaltyReason(
  type: "LATE" | "MISSED",
  taskTitle: string,
  hoursLate: number
): string {
  if (type === "LATE") {
    const roundedHours = Math.max(0.01, Math.round(hoursLate * 100) / 100);
    return `Late submission for "${taskTitle}" (${roundedHours}h after on-time cutoff)`;
  }
  return `Missed deadline for "${taskTitle}"`;
}

/**
 * Applies or updates (only when `updateExistingUnpaid` is true) an automatic
 * penalty inside a Prisma transaction using `autoKey = assignmentId` to prevent
 * duplicates. Never modifies PAID or manually WAIVED penalties, and never
 * charges deactivated users or when autoPenaltyEnabled is false.
 */
export async function applyAutomaticPenaltyInTx(
  tx: Prisma.TransactionClient,
  params: ApplyAutomaticPenaltyParams
): Promise<Penalty | null> {
  if (!params.userIsActive) {
    return null;
  }

  const resolution = resolveAutomaticPenaltyAmount({
    type: params.type,
    hoursLate: params.hoursLate,
    taskCustomLatePenalty: params.taskCustomLatePenalty,
    taskCustomMissedPenalty: params.taskCustomMissedPenalty,
    settings: params.settings,
    rules: params.activeRules,
  });

  if (!resolution.shouldCreate) {
    return null;
  }

  const penaltyType =
    params.type === "LATE" ? PenaltyType.LATE : PenaltyType.MISSED;
  const reason = buildAutoPenaltyReason(
    params.type,
    params.taskTitle,
    params.hoursLate
  );

  const existing = await tx.penalty.findUnique({
    where: { autoKey: params.assignmentId },
  });

  if (existing) {
    if (
      existing.status === PenaltyStatus.PAID ||
      existing.status === PenaltyStatus.WAIVED
    ) {
      return null;
    }

    if (params.updateExistingUnpaid) {
      return tx.penalty.update({
        where: { id: existing.id },
        data: {
          type: penaltyType,
          amount: resolution.amount,
          reason,
          updatedById: params.updatedById ?? existing.updatedById,
        },
      });
    }

    return existing;
  }

  return tx.penalty.create({
    data: {
      userId: params.userId,
      assignmentId: params.assignmentId,
      type: penaltyType,
      amount: resolution.amount,
      reason,
      status: PenaltyStatus.UNPAID,
      autoKey: params.assignmentId,
    },
  });
}

/**
 * Waives an UNPAID automatic penalty when an assignment is reopened to PENDING
 * (e.g. deadline extended) or overridden to ON_TIME. Clears `autoKey` so a
 * future late/missed occurrence can generate a fresh penalty if needed.
 * Never alters PAID penalties.
 */
export async function waiveUnpaidAutoPenaltyInTx(
  tx: Prisma.TransactionClient,
  params: {
    assignmentId: string;
    actorId: string;
    waiveReason: string;
  }
): Promise<Penalty | null> {
  const existing = await tx.penalty.findUnique({
    where: { autoKey: params.assignmentId },
  });

  if (!existing || existing.status !== PenaltyStatus.UNPAID) {
    return null;
  }

  return tx.penalty.update({
    where: { id: existing.id },
    data: {
      status: PenaltyStatus.WAIVED,
      autoKey: null,
      waiveReason: params.waiveReason,
      updatedById: params.actorId,
    },
  });
}

/**
 * Atomically marks a PENDING unsubmitted assignment as MISSED and applies
 * the automatic MISSED penalty (if enabled and user is active). Safe against
 * concurrent calls because it gates on `status: PENDING, submittedAt: null`.
 */
export async function markAssignmentMissedWithPenaltyInTx(
  tx: Prisma.TransactionClient,
  params: {
    assignmentId: string;
    userId: string;
    userIsActive: boolean;
    taskTitle: string;
    hoursLate: number;
    taskCustomLatePenalty: number | null;
    taskCustomMissedPenalty: number | null;
    settings: Pick<
      SystemSettings,
      "defaultLatePenalty" | "defaultMissedPenalty" | "autoPenaltyEnabled"
    >;
    activeRules: PenaltyRule[];
  }
): Promise<{ markedMissed: boolean; penalty: Penalty | null }> {
  const updated = await tx.taskAssignment.updateMany({
    where: {
      id: params.assignmentId,
      userId: params.userId,
      status: "PENDING",
      submittedAt: null,
    },
    data: { status: "MISSED" },
  });

  if (updated.count !== 1) {
    return { markedMissed: false, penalty: null };
  }

  const penalty = await applyAutomaticPenaltyInTx(tx, {
    assignmentId: params.assignmentId,
    userId: params.userId,
    userIsActive: params.userIsActive,
    taskTitle: params.taskTitle,
    type: "MISSED",
    hoursLate: params.hoursLate,
    taskCustomLatePenalty: params.taskCustomLatePenalty,
    taskCustomMissedPenalty: params.taskCustomMissedPenalty,
    settings: params.settings,
    activeRules: params.activeRules,
  });

  return { markedMissed: true, penalty };
}
