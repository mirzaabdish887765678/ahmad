"use server";

import { revalidatePath } from "next/cache";
import { AssignmentStatus, Role } from "@prisma/client";
import { z } from "zod";
import { type ActionState, extractFieldErrors } from "@/lib/action-helpers";
import { AuthError, requireActionSession } from "@/lib/auth-helpers";
import {
  applyAutomaticPenaltyInTx,
  markAssignmentMissedWithPenaltyInTx,
} from "@/lib/penalty-engine";
import { prisma } from "@/lib/prisma";
import { getSystemSettings } from "@/lib/settings";
import { calculateAssignmentStatus } from "@/lib/task-status";

export type SubmissionActionState = ActionState;

const submissionSchema = z
  .object({
    assignmentId: z.string().trim().min(1, "Assignment ID is required."),
    note: z
      .string()
      .trim()
      .max(2000, "Note must be at most 2000 characters.")
      .optional()
      .transform((val) => (val && val.length > 0 ? val : null)),
    proofUrl: z
      .string()
      .trim()
      .max(1000, "Proof URL must be at most 1000 characters.")
      .optional()
      .transform((val) => (val && val.length > 0 ? val : null))
      .superRefine((val, ctx) => {
        if (!val) return;
        try {
          const parsed = new URL(val);
          if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
            ctx.addIssue({
              code: "custom",
              message: "Only http:// and https:// links are allowed.",
            });
          }
        } catch {
          ctx.addIssue({
            code: "custom",
            message: "Please enter a valid http:// or https:// URL.",
          });
        }
      }),
  })
  .refine((data) => Boolean(data.note) || Boolean(data.proofUrl), {
    message: "Please provide a note, a proof link, or both.",
    path: ["note"],
  });

/**
 * Member-only: submits proof of work (note and/or http/https URL) for own
 * pending assignment using server time only. Enforces single submission and
 * blocks submissions after the missed cutoff.
 */
export async function submitAssignmentAction(
  _prevState: SubmissionActionState,
  formData: FormData
): Promise<SubmissionActionState> {
  let user;
  try {
    user = await requireActionSession();
  } catch (error) {
    if (error instanceof AuthError) {
      return { status: "error", message: error.message };
    }
    return { status: "error", message: "Authentication check failed." };
  }

  if (user.role !== Role.MEMBER) {
    return {
      status: "error",
      message: "Only members can submit task assignments.",
    };
  }

  const parsed = submissionSchema.safeParse({
    assignmentId: formData.get("assignmentId"),
    note: formData.get("note") ?? undefined,
    proofUrl: formData.get("proofUrl") ?? undefined,
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Please fix the highlighted fields.",
      fieldErrors: extractFieldErrors(parsed.error),
    };
  }

  const { assignmentId, note, proofUrl } = parsed.data;
  const serverNow = new Date();
  const [settings, activeRules] = await Promise.all([
    getSystemSettings(),
    prisma.penaltyRule.findMany({ where: { isActive: true } }),
  ]);

  const outcome = await prisma.$transaction(
    async (tx): Promise<SubmissionActionState> => {
      const assignment = await tx.taskAssignment.findUnique({
        where: { id: assignmentId },
        include: { task: true },
      });

      if (
        !assignment ||
        assignment.userId !== user.id ||
        assignment.task.deletedAt
      ) {
        return { status: "error", message: "Task assignment not found." };
      }

      if (
        assignment.submittedAt !== null ||
        assignment.status === AssignmentStatus.ON_TIME ||
        assignment.status === AssignmentStatus.LATE
      ) {
        return {
          status: "error",
          message: "This task has already been submitted.",
        };
      }

      const timing = calculateAssignmentStatus({
        dueDate: assignment.task.dueDate,
        extendedDueDate: assignment.extendedDueDate,
        taskGraceMinutes: assignment.task.graceMinutes,
        defaultGraceMinutes: settings.defaultGraceMinutes,
        lateWindowHours: settings.lateWindowHours,
        submittedAt: serverNow,
        storedStatus: assignment.status,
        now: serverNow,
      });

      if (timing.status === AssignmentStatus.MISSED) {
        if (assignment.status === AssignmentStatus.PENDING) {
          await markAssignmentMissedWithPenaltyInTx(tx, {
            assignmentId: assignment.id,
            userId: user.id,
            userIsActive: user.isActive,
            taskTitle: assignment.task.title,
            hoursLate: timing.hoursLate,
            taskCustomLatePenalty: assignment.task.customLatePenalty,
            taskCustomMissedPenalty: assignment.task.customMissedPenalty,
            settings,
            activeRules,
          });
        }
        return {
          status: "error",
          message:
            "Submission blocked: the missed cutoff for this task has passed.",
        };
      }

      const updated = await tx.taskAssignment.updateMany({
        where: {
          id: assignment.id,
          userId: user.id,
          status: AssignmentStatus.PENDING,
          submittedAt: null,
        },
        data: {
          status: timing.status,
          submittedAt: serverNow,
          note,
          proofUrl,
        },
      });

      if (updated.count !== 1) {
        return {
          status: "error",
          message: "This task has already been submitted.",
        };
      }

      let appliedAmount: number | null = null;
      if (timing.status === AssignmentStatus.LATE) {
        const penalty = await applyAutomaticPenaltyInTx(tx, {
          assignmentId: assignment.id,
          userId: user.id,
          userIsActive: user.isActive,
          taskTitle: assignment.task.title,
          type: "LATE",
          hoursLate: timing.hoursLate,
          taskCustomLatePenalty: assignment.task.customLatePenalty,
          taskCustomMissedPenalty: assignment.task.customMissedPenalty,
          settings,
          activeRules,
        });
        if (penalty) {
          appliedAmount = penalty.amount;
        }
      }

      return {
        status: "success",
        message:
          timing.status === AssignmentStatus.ON_TIME
            ? "Task marked complete (ON_TIME)."
            : appliedAmount !== null
              ? `Task marked complete (LATE — ${appliedAmount} ${settings.penaltyUnit} penalty applied).`
              : "Task marked complete (LATE — submitted after the on-time cutoff).",
      };
    }
  );

  revalidatePath("/tasks");
  revalidatePath("/dashboard");
  revalidatePath("/penalties");
  revalidatePath("/admin/tasks");
  revalidatePath("/admin/penalties");
  revalidatePath("/admin");

  return outcome;
}
