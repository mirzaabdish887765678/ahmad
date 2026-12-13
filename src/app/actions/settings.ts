"use server";

import { revalidatePath } from "next/cache";
import { PenaltyUnit, Prisma } from "@prisma/client";
import { z } from "zod";
import {
  type ActionState,
  authorizeAdmin,
  extractFieldErrors,
} from "@/lib/action-helpers";
import { findOverlappingTier } from "@/lib/penalty-rules";
import { prisma } from "@/lib/prisma";
import { getSystemSettings } from "@/lib/settings";

export type SettingsActionState = ActionState;

const nonNegativeIntSchema = z.preprocess(
  (value) => {
    if (typeof value === "string") {
      const trimmed = value.trim();
      if (trimmed === "") return NaN;
      return Number(trimmed);
    }
    return value;
  },
  z
    .number({ message: "Must be a whole number." })
    .int("Must be a whole number.")
    .min(0, "Value cannot be negative.")
    .max(1_000_000, "Value is too large.")
);

const nonNegativeHoursSchema = z.preprocess(
  (value) => {
    if (typeof value === "string") {
      const trimmed = value.trim();
      if (trimmed === "") return NaN;
      return Number(trimmed);
    }
    return value;
  },
  z
    .number({ message: "Must be a valid number of hours." })
    .finite("Must be a valid number of hours.")
    .min(0, "Hours cannot be negative.")
    .max(10_000, "Hours value is too large.")
);

const booleanSelectSchema = z.enum(["true", "false"]).transform((v) => v === "true");

const updateSettingsSchema = z.object({
  defaultLatePenalty: nonNegativeIntSchema,
  defaultMissedPenalty: nonNegativeIntSchema,
  defaultGraceMinutes: nonNegativeIntSchema,
  lateWindowHours: nonNegativeIntSchema,
  penaltyUnit: z.nativeEnum(PenaltyUnit, {
    message: "Penalty unit must be Points or PKR.",
  }),
  autoPenaltyEnabled: booleanSelectSchema,
});

const tierBaseSchema = z
  .object({
    minHoursLate: nonNegativeHoursSchema,
    maxHoursLate: nonNegativeHoursSchema,
    amount: nonNegativeIntSchema,
    isActive: booleanSelectSchema,
  })
  .refine((data) => data.maxHoursLate > data.minHoursLate, {
    message: "Max hours late must be greater than min hours late.",
    path: ["maxHoursLate"],
  });

const updateTierSchema = tierBaseSchema.extend({
  ruleId: z.string().trim().min(1, "Rule ID is required."),
});

const deleteTierSchema = z.object({
  ruleId: z.string().trim().min(1, "Rule ID is required."),
});

function revalidateSettingsRoutes() {
  revalidatePath("/admin/settings");
  revalidatePath("/admin/tasks");
  revalidatePath("/admin");
  revalidatePath("/tasks");
  revalidatePath("/dashboard");
}

/**
 * Admin-only: updates global system settings and writes an audit log entry.
 * Changing penaltyUnit updates the display label only; existing penalties are unchanged.
 */
export async function updateSystemSettingsAction(
  _prevState: SettingsActionState,
  formData: FormData
): Promise<SettingsActionState> {
  const authResult = await authorizeAdmin();
  if (!authResult.ok) return authResult.state;

  const parsed = updateSettingsSchema.safeParse({
    defaultLatePenalty: formData.get("defaultLatePenalty"),
    defaultMissedPenalty: formData.get("defaultMissedPenalty"),
    defaultGraceMinutes: formData.get("defaultGraceMinutes"),
    lateWindowHours: formData.get("lateWindowHours"),
    penaltyUnit: formData.get("penaltyUnit"),
    autoPenaltyEnabled: formData.get("autoPenaltyEnabled"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Please fix the highlighted fields.",
      fieldErrors: extractFieldErrors(parsed.error),
    };
  }

  const next = parsed.data;
  const current = await getSystemSettings();

  if (
    current.defaultLatePenalty === next.defaultLatePenalty &&
    current.defaultMissedPenalty === next.defaultMissedPenalty &&
    current.defaultGraceMinutes === next.defaultGraceMinutes &&
    current.lateWindowHours === next.lateWindowHours &&
    current.penaltyUnit === next.penaltyUnit &&
    current.autoPenaltyEnabled === next.autoPenaltyEnabled
  ) {
    return {
      status: "success",
      message: "No settings changes were made.",
    };
  }

  await prisma.$transaction(async (tx) => {
    await tx.systemSettings.update({
      where: { id: "default" },
      data: next,
    });

    await tx.auditLog.create({
      data: {
        actorId: authResult.admin.id,
        action: "SETTINGS_UPDATED",
        entity: "SystemSettings",
        entityId: "default",
        oldValue: {
          defaultLatePenalty: current.defaultLatePenalty,
          defaultMissedPenalty: current.defaultMissedPenalty,
          defaultGraceMinutes: current.defaultGraceMinutes,
          lateWindowHours: current.lateWindowHours,
          penaltyUnit: current.penaltyUnit,
          autoPenaltyEnabled: current.autoPenaltyEnabled,
        },
        newValue: next,
      },
    });
  });

  revalidateSettingsRoutes();

  return {
    status: "success",
    message: "System settings saved.",
  };
}

/**
 * Admin-only: creates a late penalty tier rule after verifying no active overlap.
 */
export async function createPenaltyRuleAction(
  _prevState: SettingsActionState,
  formData: FormData
): Promise<SettingsActionState> {
  const authResult = await authorizeAdmin();
  if (!authResult.ok) return authResult.state;

  const parsed = tierBaseSchema.safeParse({
    minHoursLate: formData.get("minHoursLate"),
    maxHoursLate: formData.get("maxHoursLate"),
    amount: formData.get("amount"),
    isActive: formData.get("isActive") ?? "true",
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Please fix the highlighted fields.",
      fieldErrors: extractFieldErrors(parsed.error),
    };
  }

  const data = parsed.data;

  const result = await prisma.$transaction(
    async (tx): Promise<SettingsActionState> => {
      const existingRules = await tx.penaltyRule.findMany();
      const overlap = findOverlappingTier(data, existingRules);

      if (overlap) {
        return {
          status: "error",
          message: `Tier overlaps with an existing active tier (${overlap.minHoursLate}h to ${overlap.maxHoursLate}h).`,
        };
      }

      const created = await tx.penaltyRule.create({
        data,
      });

      await tx.auditLog.create({
        data: {
          actorId: authResult.admin.id,
          action: "PENALTY_RULE_CREATED",
          entity: "PenaltyRule",
          entityId: created.id,
          oldValue: Prisma.JsonNull,
          newValue: {
            minHoursLate: created.minHoursLate,
            maxHoursLate: created.maxHoursLate,
            amount: created.amount,
            isActive: created.isActive,
          },
        },
      });

      return {
        status: "success",
        message: `Added tier rule (> ${created.minHoursLate}h up to ${created.maxHoursLate}h = ${created.amount}).`,
      };
    }
  );

  if (result.status === "success") {
    revalidateSettingsRoutes();
  }

  return result;
}

/**
 * Admin-only: edits or toggles an existing late penalty tier rule without overlap.
 */
export async function updatePenaltyRuleAction(
  _prevState: SettingsActionState,
  formData: FormData
): Promise<SettingsActionState> {
  const authResult = await authorizeAdmin();
  if (!authResult.ok) return authResult.state;

  const parsed = updateTierSchema.safeParse({
    ruleId: formData.get("ruleId"),
    minHoursLate: formData.get("minHoursLate"),
    maxHoursLate: formData.get("maxHoursLate"),
    amount: formData.get("amount"),
    isActive: formData.get("isActive"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Please fix the highlighted fields.",
      fieldErrors: extractFieldErrors(parsed.error),
    };
  }

  const { ruleId, ...next } = parsed.data;

  const result = await prisma.$transaction(
    async (tx): Promise<SettingsActionState> => {
      const existing = await tx.penaltyRule.findUnique({
        where: { id: ruleId },
      });
      if (!existing) {
        return { status: "error", message: "Tier rule not found." };
      }

      const allRules = await tx.penaltyRule.findMany();
      const overlap = findOverlappingTier(
        { id: ruleId, ...next },
        allRules
      );

      if (overlap) {
        return {
          status: "error",
          message: `Tier overlaps with an existing active tier (${overlap.minHoursLate}h to ${overlap.maxHoursLate}h).`,
        };
      }

      const updated = await tx.penaltyRule.update({
        where: { id: ruleId },
        data: next,
      });

      await tx.auditLog.create({
        data: {
          actorId: authResult.admin.id,
          action: "PENALTY_RULE_UPDATED",
          entity: "PenaltyRule",
          entityId: updated.id,
          oldValue: {
            minHoursLate: existing.minHoursLate,
            maxHoursLate: existing.maxHoursLate,
            amount: existing.amount,
            isActive: existing.isActive,
          },
          newValue: {
            minHoursLate: updated.minHoursLate,
            maxHoursLate: updated.maxHoursLate,
            amount: updated.amount,
            isActive: updated.isActive,
          },
        },
      });

      return {
        status: "success",
        message: "Tier rule updated.",
      };
    }
  );

  if (result.status === "success") {
    revalidateSettingsRoutes();
  }

  return result;
}

/**
 * Admin-only: deletes a late penalty tier rule and records an audit log entry.
 * Existing penalties already copied their amounts and are unaffected.
 */
export async function deletePenaltyRuleAction(
  _prevState: SettingsActionState,
  formData: FormData
): Promise<SettingsActionState> {
  const authResult = await authorizeAdmin();
  if (!authResult.ok) return authResult.state;

  const parsed = deleteTierSchema.safeParse({
    ruleId: formData.get("ruleId"),
  });

  if (!parsed.success) {
    return { status: "error", message: "Invalid rule ID." };
  }

  const { ruleId } = parsed.data;

  const result = await prisma.$transaction(
    async (tx): Promise<SettingsActionState> => {
      const existing = await tx.penaltyRule.findUnique({
        where: { id: ruleId },
      });
      if (!existing) {
        return { status: "error", message: "Tier rule not found." };
      }

      await tx.penaltyRule.delete({
        where: { id: ruleId },
      });

      await tx.auditLog.create({
        data: {
          actorId: authResult.admin.id,
          action: "PENALTY_RULE_DELETED",
          entity: "PenaltyRule",
          entityId: existing.id,
          oldValue: {
            minHoursLate: existing.minHoursLate,
            maxHoursLate: existing.maxHoursLate,
            amount: existing.amount,
            isActive: existing.isActive,
          },
          newValue: Prisma.JsonNull,
        },
      });

      return {
        status: "success",
        message: "Tier rule removed.",
      };
    }
  );

  if (result.status === "success") {
    revalidateSettingsRoutes();
  }

  return result;
}
