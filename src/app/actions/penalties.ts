"use server";

import { revalidatePath } from "next/cache";
import { PenaltyStatus, PenaltyType, Prisma } from "@prisma/client";
import { z } from "zod";
import {
  type ActionState,
  authorizeAdmin,
  extractFieldErrors,
} from "@/lib/action-helpers";
import { prisma } from "@/lib/prisma";
import { getSystemSettings } from "@/lib/settings";

export type PenaltyActionState = ActionState;

const markPaidSchema = z.object({
  penaltyId: z.string().trim().min(1, "Penalty ID is required."),
  reason: z
    .string()
    .trim()
    .max(500, "Note must be at most 500 characters.")
    .optional(),
});

const waivePenaltySchema = z.object({
  penaltyId: z.string().trim().min(1, "Penalty ID is required."),
  waiveReason: z
    .string()
    .trim()
    .min(1, "A written reason is required to waive a penalty.")
    .max(500, "Reason must be at most 500 characters."),
});

const manualAdjustmentSchema = z.object({
  userId: z.string().trim().min(1, "Please select a member."),
  amount: z.preprocess(
    (value) => {
      if (typeof value === "string") {
        const trimmed = value.trim();
        if (trimmed === "") return NaN;
        return Number(trimmed);
      }
      return value;
    },
    z
      .number({ message: "Amount must be a whole number." })
      .int("Amount must be a whole number.")
      .refine((v) => v !== 0, "Adjustment amount cannot be zero.")
      .refine(
        (v) => v >= -1_000_000 && v <= 1_000_000,
        "Adjustment amount is out of range."
      )
  ),
  specificPenalty: z
    .string()
    .trim()
    .max(200, "Specific penalty must be at most 200 characters.")
    .optional()
    .transform((value) => (value && value.length > 0 ? value : null)),
  reason: z
    .string()
    .trim()
    .min(1, "A written reason is required for a manual adjustment.")
    .max(500, "Reason must be at most 500 characters."),
});

function revalidatePenaltyRoutes() {
  revalidatePath("/admin/penalties");
  revalidatePath("/penalties");
  revalidatePath("/admin");
  revalidatePath("/dashboard");
}

/**
 * Admin-only: marks an UNPAID penalty as PAID and records an audit log entry.
 */
export async function markPenaltyPaidAction(
  _prevState: PenaltyActionState,
  formData: FormData
): Promise<PenaltyActionState> {
  const authResult = await authorizeAdmin();
  if (!authResult.ok) return authResult.state;

  const parsed = markPaidSchema.safeParse({
    penaltyId: formData.get("penaltyId"),
    reason: formData.get("reason") || undefined,
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Please fix the highlighted fields.",
      fieldErrors: extractFieldErrors(parsed.error),
    };
  }

  const { penaltyId, reason } = parsed.data;

  const result = await prisma.$transaction(
    async (tx): Promise<PenaltyActionState> => {
      const existing = await tx.penalty.findUnique({
        where: { id: penaltyId },
        include: { user: { select: { name: true } } },
      });

      if (!existing) {
        return { status: "error", message: "Penalty not found." };
      }

      if (existing.status !== PenaltyStatus.UNPAID) {
        return {
          status: "error",
          message: "Only unpaid penalties can be marked as paid.",
        };
      }

      await tx.penalty.update({
        where: { id: existing.id },
        data: {
          status: PenaltyStatus.PAID,
          updatedById: authResult.admin.id,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: authResult.admin.id,
          action: "PENALTY_MARKED_PAID",
          entity: "Penalty",
          entityId: existing.id,
          oldValue: {
            status: existing.status,
            amount: existing.amount,
            userId: existing.userId,
          },
          newValue: {
            status: PenaltyStatus.PAID,
            amount: existing.amount,
            userId: existing.userId,
          },
          reason: reason || null,
        },
      });

      return {
        status: "success",
        message: `Marked penalty for ${existing.user.name} as PAID.`,
      };
    }
  );

  if (result.status === "success") {
    revalidatePenaltyRoutes();
  }

  return result;
}

/**
 * Admin-only: manually waives an UNPAID penalty with a written reason.
 * Preserves `autoKey` (Section 07) so the automatic penalty is not recreated.
 */
export async function waivePenaltyAction(
  _prevState: PenaltyActionState,
  formData: FormData
): Promise<PenaltyActionState> {
  const authResult = await authorizeAdmin();
  if (!authResult.ok) return authResult.state;

  const parsed = waivePenaltySchema.safeParse({
    penaltyId: formData.get("penaltyId"),
    waiveReason: formData.get("waiveReason"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Please provide a written reason to waive this penalty.",
      fieldErrors: extractFieldErrors(parsed.error),
    };
  }

  const { penaltyId, waiveReason } = parsed.data;

  const result = await prisma.$transaction(
    async (tx): Promise<PenaltyActionState> => {
      const existing = await tx.penalty.findUnique({
        where: { id: penaltyId },
        include: { user: { select: { name: true } } },
      });

      if (!existing) {
        return { status: "error", message: "Penalty not found." };
      }

      if (existing.status !== PenaltyStatus.UNPAID) {
        return {
          status: "error",
          message: "Only unpaid penalties can be waived.",
        };
      }

      await tx.penalty.update({
        where: { id: existing.id },
        data: {
          status: PenaltyStatus.WAIVED,
          waiveReason,
          updatedById: authResult.admin.id,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: authResult.admin.id,
          action: "PENALTY_WAIVED",
          entity: "Penalty",
          entityId: existing.id,
          oldValue: {
            status: existing.status,
            amount: existing.amount,
            userId: existing.userId,
          },
          newValue: {
            status: PenaltyStatus.WAIVED,
            amount: existing.amount,
            userId: existing.userId,
            waiveReason,
          },
          reason: waiveReason,
        },
      });

      return {
        status: "success",
        message: `Waived penalty for ${existing.user.name}.`,
      };
    }
  );

  if (result.status === "success") {
    revalidatePenaltyRoutes();
  }

  return result;
}

/**
 * Admin-only: creates a standalone manual adjustment penalty (positive extra
 * fine or negative credit) with no linked task and records an audit log entry.
 */
export async function createManualAdjustmentAction(
  _prevState: PenaltyActionState,
  formData: FormData
): Promise<PenaltyActionState> {
  const authResult = await authorizeAdmin();
  if (!authResult.ok) return authResult.state;

  const parsed = manualAdjustmentSchema.safeParse({
    userId: formData.get("userId"),
    amount: formData.get("amount"),
    specificPenalty: formData.get("specificPenalty") ?? undefined,
    reason: formData.get("reason"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Please fix the highlighted fields.",
      fieldErrors: extractFieldErrors(parsed.error),
    };
  }

  const { userId, amount, specificPenalty, reason } = parsed.data;
  const finalReason = specificPenalty ? `[${specificPenalty}] ${reason}` : reason;
  const settings = await getSystemSettings();

  const result = await prisma.$transaction(
    async (tx): Promise<PenaltyActionState> => {
      const targetUser = await tx.user.findUnique({
        where: { id: userId },
        select: { id: true, name: true },
      });

      if (!targetUser) {
        return {
          status: "error",
          message: "Member not found.",
          fieldErrors: { userId: "Member not found." },
        };
      }

      const created = await tx.penalty.create({
        data: {
          userId: targetUser.id,
          assignmentId: null,
          type: PenaltyType.MANUAL,
          amount,
          reason: finalReason,
          status: PenaltyStatus.UNPAID,
          autoKey: null,
          updatedById: authResult.admin.id,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: authResult.admin.id,
          action: "PENALTY_MANUAL_ADJUSTMENT",
          entity: "Penalty",
          entityId: created.id,
          oldValue: Prisma.JsonNull,
          newValue: {
            userId: targetUser.id,
            type: PenaltyType.MANUAL,
            amount,
            specificPenalty,
            status: PenaltyStatus.UNPAID,
          },
          reason: finalReason,
        },
      });

      const kind = amount > 0 ? "extra fine" : "credit";
      return {
        status: "success",
        message: `Added manual ${kind} (${amount} ${settings.penaltyUnit}) for ${targetUser.name}.`,
      };
    }
  );

  if (result.status === "success") {
    revalidatePenaltyRoutes();
  }

  return result;
}
