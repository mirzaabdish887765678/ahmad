"use server";

import { revalidatePath } from "next/cache";
import { AssignmentStatus, Prisma, Role } from "@prisma/client";
import { z } from "zod";
import {
  type ActionState,
  authorizeAdmin,
  extractFieldErrors,
} from "@/lib/action-helpers";
import {
  applyAutomaticPenaltyInTx,
  waiveUnpaidAutoPenaltyInTx,
} from "@/lib/penalty-engine";
import { prisma } from "@/lib/prisma";
import { getSystemSettings } from "@/lib/settings";
import { calculateAssignmentStatus } from "@/lib/task-status";
import { parseKarachiDateTimeInput } from "@/lib/time";

export type TaskActionState = ActionState;

const optionalNonNegativeIntSchema = z.preprocess(
  (value) => {
    if (value === null || value === undefined) return null;
    if (typeof value === "string") {
      const trimmed = value.trim();
      if (trimmed === "") return null;
      const num = Number(trimmed);
      return Number.isFinite(num) ? num : NaN;
    }
    return value;
  },
  z
    .number({ message: "Must be a whole number." })
    .int("Must be a whole number.")
    .min(0, "Value cannot be negative.")
    .max(1_000_000, "Value is too large.")
    .nullable()
);

const karachiDateTimeSchema = z
  .string()
  .trim()
  .min(1, "Date and time (Asia/Karachi) is required.")
  .transform((val, ctx) => {
    const parsed = parseKarachiDateTimeInput(val);
    if (!parsed) {
      ctx.addIssue({
        code: "custom",
        message: "Please enter a valid date and time.",
      });
      return z.NEVER;
    }
    return parsed;
  });

const taskBaseSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Title is required.")
    .max(150, "Title must be at most 150 characters."),
  description: z
    .string()
    .trim()
    .min(1, "Description is required.")
    .max(5000, "Description must be at most 5000 characters."),
  category: z
    .string()
    .trim()
    .min(1, "Category is required.")
    .max(80, "Category must be at most 80 characters."),
  dueDate: karachiDateTimeSchema,
  graceMinutes: optionalNonNegativeIntSchema,
  customLatePenalty: optionalNonNegativeIntSchema,
  customMissedPenalty: optionalNonNegativeIntSchema,
});

const createTaskSchema = taskBaseSchema.extend({
  assignMode: z.enum(["ALL_ACTIVE", "SELECTED"], {
    message: "Please select how to assign this task.",
  }),
  assigneeIds: z.array(z.string().trim().min(1)).default([]),
});

const updateTaskSchema = taskBaseSchema.extend({
  taskId: z.string().trim().min(1, "Task ID is required."),
});

const addAssigneesSchema = z.object({
  taskId: z.string().trim().min(1, "Task ID is required."),
  assigneeIds: z
    .array(z.string().trim().min(1))
    .min(1, "Please select at least one active member."),
});

const reassignSchema = z.object({
  assignmentId: z.string().trim().min(1, "Assignment ID is required."),
  newUserId: z.string().trim().min(1, "Please select a member."),
  reason: z
    .string()
    .trim()
    .max(500, "Reason must be at most 500 characters.")
    .optional(),
});

const extendDeadlineSchema = z
  .object({
    taskId: z.string().trim().min(1, "Task ID is required."),
    scope: z.enum(["ALL", "ONE"]),
    assignmentId: z.string().trim().optional(),
    newDueDate: karachiDateTimeSchema,
    reason: z
      .string()
      .trim()
      .max(500, "Reason must be at most 500 characters.")
      .optional(),
  })
  .refine(
    (data) =>
      data.scope !== "ONE" ||
      (typeof data.assignmentId === "string" && data.assignmentId.length > 0),
    {
      message: "Assignment is required for single-member extension.",
      path: ["assignmentId"],
    }
  );

const softDeleteSchema = z.object({
  taskId: z.string().trim().min(1, "Task ID is required."),
  reason: z
    .string()
    .trim()
    .max(500, "Reason must be at most 500 characters.")
    .optional(),
});

const overrideStatusSchema = z.object({
  assignmentId: z.string().trim().min(1, "Assignment ID is required."),
  targetStatus: z.nativeEnum(AssignmentStatus, {
    message: "Invalid target status.",
  }),
  reason: z
    .string()
    .trim()
    .min(1, "A written reason is required to override status.")
    .max(500, "Reason must be at most 500 characters."),
});

function parseUniqueStringList(values: FormDataEntryValue[]): string[] {
  const unique = new Set<string>();
  for (const val of values) {
    if (typeof val === "string") {
      const trimmed = val.trim();
      if (trimmed) unique.add(trimmed);
    }
  }
  return Array.from(unique);
}

function revalidateTaskRoutes() {
  revalidatePath("/admin/tasks");
  revalidatePath("/admin/penalties");
  revalidatePath("/admin");
  revalidatePath("/tasks");
  revalidatePath("/penalties");
  revalidatePath("/dashboard");
}

async function extendAndReopenIfMissedInTx(
  tx: Prisma.TransactionClient,
  params: {
    assignmentId: string;
    currentStatus: AssignmentStatus;
    newDueDate: Date;
    canReopenMissed: boolean;
    actorId: string;
    reason?: string;
  }
): Promise<AssignmentStatus> {
  const nextStatus =
    params.currentStatus === AssignmentStatus.MISSED && params.canReopenMissed
      ? AssignmentStatus.PENDING
      : params.currentStatus;

  await tx.taskAssignment.update({
    where: { id: params.assignmentId },
    data: {
      extendedDueDate: params.newDueDate,
      status: nextStatus,
    },
  });

  if (
    params.currentStatus === AssignmentStatus.MISSED &&
    nextStatus === AssignmentStatus.PENDING
  ) {
    const waived = await waiveUnpaidAutoPenaltyInTx(tx, {
      assignmentId: params.assignmentId,
      actorId: params.actorId,
      waiveReason: params.reason
        ? `Deadline extended: ${params.reason}`
        : "Deadline extended by admin",
    });

    if (waived) {
      await tx.auditLog.create({
        data: {
          actorId: params.actorId,
          action: "PENALTY_WAIVED_ON_EXTENSION",
          entity: "Penalty",
          entityId: waived.id,
          oldValue: { status: "UNPAID", autoKey: params.assignmentId },
          newValue: { status: "WAIVED", autoKey: null },
          reason: waived.waiveReason,
        },
      });
    }
  }

  return nextStatus;
}

/**
 * Admin-only: creates a task and assigns it to one, several, or all active members.
 */
export async function createTaskAction(
  _prevState: TaskActionState,
  formData: FormData
): Promise<TaskActionState> {
  const authResult = await authorizeAdmin();
  if (!authResult.ok) return authResult.state;

  const parsed = createTaskSchema.safeParse({
    title: formData.get("title"),
    description: formData.get("description"),
    category: formData.get("category"),
    dueDate: formData.get("dueDate"),
    graceMinutes: formData.get("graceMinutes"),
    customLatePenalty: formData.get("customLatePenalty"),
    customMissedPenalty: formData.get("customMissedPenalty"),
    assignMode: formData.get("assignMode"),
    assigneeIds: parseUniqueStringList(formData.getAll("assigneeIds")),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Please fix the highlighted fields.",
      fieldErrors: extractFieldErrors(parsed.error),
    };
  }

  const data = parsed.data;
  let targetMemberIds: string[] = [];

  if (data.assignMode === "ALL_ACTIVE") {
    const activeMembers = await prisma.user.findMany({
      where: { role: Role.MEMBER, isActive: true },
      select: { id: true },
    });
    if (activeMembers.length === 0) {
      return {
        status: "error",
        message: "No active members found to assign this task.",
        fieldErrors: {
          assigneeIds: "Add or activate at least one member first.",
        },
      };
    }
    targetMemberIds = activeMembers.map((m) => m.id);
  } else {
    if (data.assigneeIds.length === 0) {
      return {
        status: "error",
        message: "Please select at least one active member.",
        fieldErrors: {
          assigneeIds: "Select at least one active member.",
        },
      };
    }

    const activeSelected = await prisma.user.findMany({
      where: {
        id: { in: data.assigneeIds },
        role: Role.MEMBER,
        isActive: true,
      },
      select: { id: true },
    });

    if (activeSelected.length !== data.assigneeIds.length) {
      return {
        status: "error",
        message:
          "Only active members can be assigned tasks. Please refresh and try again.",
        fieldErrors: {
          assigneeIds: "One or more selected users are not active members.",
        },
      };
    }

    targetMemberIds = activeSelected.map((m) => m.id);
  }

  await prisma.$transaction(async (tx) => {
    const createdTask = await tx.task.create({
      data: {
        title: data.title,
        description: data.description,
        category: data.category,
        dueDate: data.dueDate,
        graceMinutes: data.graceMinutes,
        customLatePenalty: data.customLatePenalty,
        customMissedPenalty: data.customMissedPenalty,
        createdById: authResult.admin.id,
      },
    });

    await tx.taskAssignment.createMany({
      data: targetMemberIds.map((userId) => ({
        taskId: createdTask.id,
        userId,
        status: AssignmentStatus.PENDING,
      })),
    });

    await tx.auditLog.create({
      data: {
        actorId: authResult.admin.id,
        action: "TASK_CREATED",
        entity: "Task",
        entityId: createdTask.id,
        oldValue: Prisma.JsonNull,
        newValue: {
          title: createdTask.title,
          category: createdTask.category,
          dueDate: createdTask.dueDate.toISOString(),
          graceMinutes: createdTask.graceMinutes,
          customLatePenalty: createdTask.customLatePenalty,
          customMissedPenalty: createdTask.customMissedPenalty,
          assignMode: data.assignMode,
          assigneeCount: targetMemberIds.length,
        },
      },
    });
  });

  revalidateTaskRoutes();

  return {
    status: "success",
    message: `Task "${data.title}" created and assigned to ${targetMemberIds.length} ${targetMemberIds.length === 1 ? "member" : "members"}.`,
  };
}

/**
 * Admin-only: edits task details, due date, custom grace minutes, and custom penalties.
 */
export async function updateTaskAction(
  _prevState: TaskActionState,
  formData: FormData
): Promise<TaskActionState> {
  const authResult = await authorizeAdmin();
  if (!authResult.ok) return authResult.state;

  const parsed = updateTaskSchema.safeParse({
    taskId: formData.get("taskId"),
    title: formData.get("title"),
    description: formData.get("description"),
    category: formData.get("category"),
    dueDate: formData.get("dueDate"),
    graceMinutes: formData.get("graceMinutes"),
    customLatePenalty: formData.get("customLatePenalty"),
    customMissedPenalty: formData.get("customMissedPenalty"),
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
    async (tx): Promise<TaskActionState> => {
      const existing = await tx.task.findUnique({
        where: { id: data.taskId },
      });

      if (!existing || existing.deletedAt) {
        return { status: "error", message: "Task not found." };
      }

      const updated = await tx.task.update({
        where: { id: existing.id },
        data: {
          title: data.title,
          description: data.description,
          category: data.category,
          dueDate: data.dueDate,
          graceMinutes: data.graceMinutes,
          customLatePenalty: data.customLatePenalty,
          customMissedPenalty: data.customMissedPenalty,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: authResult.admin.id,
          action: "TASK_UPDATED",
          entity: "Task",
          entityId: updated.id,
          oldValue: {
            title: existing.title,
            category: existing.category,
            dueDate: existing.dueDate.toISOString(),
            graceMinutes: existing.graceMinutes,
            customLatePenalty: existing.customLatePenalty,
            customMissedPenalty: existing.customMissedPenalty,
          },
          newValue: {
            title: updated.title,
            category: updated.category,
            dueDate: updated.dueDate.toISOString(),
            graceMinutes: updated.graceMinutes,
            customLatePenalty: updated.customLatePenalty,
            customMissedPenalty: updated.customMissedPenalty,
          },
        },
      });

      return {
        status: "success",
        message: `Task "${updated.title}" updated successfully.`,
      };
    }
  );

  if (result.status === "success") {
    revalidateTaskRoutes();
  }

  return result;
}

/**
 * Admin-only: manually adds newly selected active members to an existing task.
 */
export async function addTaskAssigneesAction(
  _prevState: TaskActionState,
  formData: FormData
): Promise<TaskActionState> {
  const authResult = await authorizeAdmin();
  if (!authResult.ok) return authResult.state;

  const parsed = addAssigneesSchema.safeParse({
    taskId: formData.get("taskId"),
    assigneeIds: parseUniqueStringList(formData.getAll("assigneeIds")),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Please select at least one active member.",
      fieldErrors: extractFieldErrors(parsed.error),
    };
  }

  const { taskId, assigneeIds } = parsed.data;

  const result = await prisma.$transaction(
    async (tx): Promise<TaskActionState> => {
      const task = await tx.task.findUnique({
        where: { id: taskId },
        include: { assignments: { select: { userId: true } } },
      });

      if (!task || task.deletedAt) {
        return { status: "error", message: "Task not found." };
      }

      const activeSelected = await tx.user.findMany({
        where: {
          id: { in: assigneeIds },
          role: Role.MEMBER,
          isActive: true,
        },
        select: { id: true },
      });

      if (activeSelected.length !== assigneeIds.length) {
        return {
          status: "error",
          message: "Only active members can be assigned to tasks.",
        };
      }

      const alreadyAssigned = new Set(task.assignments.map((a) => a.userId));
      const newMemberIds = activeSelected
        .map((u) => u.id)
        .filter((id) => !alreadyAssigned.has(id));

      if (newMemberIds.length === 0) {
        return {
          status: "error",
          message: "All selected members are already assigned to this task.",
        };
      }

      await tx.taskAssignment.createMany({
        data: newMemberIds.map((userId) => ({
          taskId: task.id,
          userId,
          status: AssignmentStatus.PENDING,
        })),
      });

      await tx.auditLog.create({
        data: {
          actorId: authResult.admin.id,
          action: "TASK_ASSIGNEES_ADDED",
          entity: "Task",
          entityId: task.id,
          oldValue: Prisma.JsonNull,
          newValue: { addedUserIds: newMemberIds },
        },
      });

      return {
        status: "success",
        message: `Added ${newMemberIds.length} ${newMemberIds.length === 1 ? "member" : "members"} to "${task.title}".`,
      };
    }
  );

  if (result.status === "success") {
    revalidateTaskRoutes();
  }

  return result;
}

/**
 * Admin-only: reassigns an unsubmitted PENDING assignment to another active member.
 */
export async function reassignAssignmentAction(
  _prevState: TaskActionState,
  formData: FormData
): Promise<TaskActionState> {
  const authResult = await authorizeAdmin();
  if (!authResult.ok) return authResult.state;

  const parsed = reassignSchema.safeParse({
    assignmentId: formData.get("assignmentId"),
    newUserId: formData.get("newUserId"),
    reason: formData.get("reason") || undefined,
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Please fix the highlighted fields.",
      fieldErrors: extractFieldErrors(parsed.error),
    };
  }

  const { assignmentId, newUserId, reason } = parsed.data;
  const settings = await getSystemSettings();
  const now = new Date();

  const result = await prisma.$transaction(
    async (tx): Promise<TaskActionState> => {
      const assignment = await tx.taskAssignment.findUnique({
        where: { id: assignmentId },
        include: {
          task: true,
          user: { select: { id: true, name: true } },
        },
      });

      if (!assignment || assignment.task.deletedAt) {
        return { status: "error", message: "Assignment not found." };
      }

      if (assignment.submittedAt) {
        return {
          status: "error",
          message: "Submitted assignments cannot be reassigned.",
        };
      }

      const timing = calculateAssignmentStatus({
        dueDate: assignment.task.dueDate,
        extendedDueDate: assignment.extendedDueDate,
        taskGraceMinutes: assignment.task.graceMinutes,
        defaultGraceMinutes: settings.defaultGraceMinutes,
        lateWindowHours: settings.lateWindowHours,
        submittedAt: assignment.submittedAt,
        storedStatus: assignment.status,
        now,
      });

      if (timing.status !== AssignmentStatus.PENDING) {
        return {
          status: "error",
          message: "Only pending assignments can be reassigned.",
        };
      }

      if (newUserId === assignment.userId) {
        return {
          status: "error",
          message: "Please select a different active member.",
        };
      }

      const targetMember = await tx.user.findUnique({
        where: { id: newUserId },
        select: { id: true, name: true, role: true, isActive: true },
      });

      if (
        !targetMember ||
        !targetMember.isActive ||
        targetMember.role !== Role.MEMBER
      ) {
        return {
          status: "error",
          message: "Reassignment target must be an active member.",
        };
      }

      const duplicate = await tx.taskAssignment.findUnique({
        where: {
          taskId_userId: {
            taskId: assignment.taskId,
            userId: targetMember.id,
          },
        },
        select: { id: true },
      });

      if (duplicate) {
        return {
          status: "error",
          message: `${targetMember.name} is already assigned to this task.`,
        };
      }

      await tx.taskAssignment.update({
        where: { id: assignment.id },
        data: { userId: targetMember.id },
      });

      await tx.auditLog.create({
        data: {
          actorId: authResult.admin.id,
          action: "ASSIGNMENT_REASSIGNED",
          entity: "TaskAssignment",
          entityId: assignment.id,
          oldValue: {
            userId: assignment.user.id,
            userName: assignment.user.name,
          },
          newValue: {
            userId: targetMember.id,
            userName: targetMember.name,
          },
          reason: reason || null,
        },
      });

      return {
        status: "success",
        message: `Reassigned "${assignment.task.title}" from ${assignment.user.name} to ${targetMember.name}.`,
      };
    }
  );

  if (result.status === "success") {
    revalidateTaskRoutes();
  }

  return result;
}

/**
 * Admin-only: extends the deadline for everyone (unsubmitted) or for one member.
 * Returns unsubmitted MISSED assignments to PENDING if the new missed cutoff is in the future.
 */
export async function extendDeadlineAction(
  _prevState: TaskActionState,
  formData: FormData
): Promise<TaskActionState> {
  const authResult = await authorizeAdmin();
  if (!authResult.ok) return authResult.state;

  const parsed = extendDeadlineSchema.safeParse({
    taskId: formData.get("taskId"),
    scope: formData.get("scope"),
    assignmentId: formData.get("assignmentId") || undefined,
    newDueDate: formData.get("newDueDate"),
    reason: formData.get("reason") || undefined,
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Please fix the highlighted fields.",
      fieldErrors: extractFieldErrors(parsed.error),
    };
  }

  const { taskId, scope, assignmentId, newDueDate, reason } = parsed.data;
  const settings = await getSystemSettings();
  const now = new Date();

  const result = await prisma.$transaction(
    async (tx): Promise<TaskActionState> => {
      const task = await tx.task.findUnique({
        where: { id: taskId },
      });

      if (!task || task.deletedAt) {
        return { status: "error", message: "Task not found." };
      }

      const newTiming = calculateAssignmentStatus({
        dueDate: task.dueDate,
        extendedDueDate: newDueDate,
        taskGraceMinutes: task.graceMinutes,
        defaultGraceMinutes: settings.defaultGraceMinutes,
        lateWindowHours: settings.lateWindowHours,
        submittedAt: null,
        now,
      });

      const canReopenMissed = newTiming.missedCutoff.getTime() >= now.getTime();

      if (scope === "ONE") {
        const assignment = await tx.taskAssignment.findUnique({
          where: { id: assignmentId! },
          include: { user: { select: { name: true } } },
        });

        if (!assignment || assignment.taskId !== task.id) {
          return { status: "error", message: "Assignment not found." };
        }

        if (assignment.submittedAt) {
          return {
            status: "error",
            message: "Submitted assignments cannot be extended.",
          };
        }

        const nextStatus = await extendAndReopenIfMissedInTx(tx, {
          assignmentId: assignment.id,
          currentStatus: assignment.status,
          newDueDate,
          canReopenMissed,
          actorId: authResult.admin.id,
          reason,
        });

        await tx.auditLog.create({
          data: {
            actorId: authResult.admin.id,
            action: "ASSIGNMENT_DEADLINE_EXTENDED",
            entity: "TaskAssignment",
            entityId: assignment.id,
            oldValue: {
              extendedDueDate: assignment.extendedDueDate?.toISOString() ?? null,
              status: assignment.status,
            },
            newValue: {
              extendedDueDate: newDueDate.toISOString(),
              status: nextStatus,
            },
            reason: reason || null,
          },
        });

        return {
          status: "success",
          message: `Extended deadline for ${assignment.user.name}.`,
        };
      }

      const unsubmitted = await tx.taskAssignment.findMany({
        where: { taskId: task.id, submittedAt: null },
        select: { id: true, status: true },
      });

      if (unsubmitted.length === 0) {
        return {
          status: "error",
          message: "There are no unsubmitted assignments on this task to extend.",
        };
      }

      for (const item of unsubmitted) {
        await extendAndReopenIfMissedInTx(tx, {
          assignmentId: item.id,
          currentStatus: item.status,
          newDueDate,
          canReopenMissed,
          actorId: authResult.admin.id,
          reason,
        });
      }

      await tx.auditLog.create({
        data: {
          actorId: authResult.admin.id,
          action: "TASK_DEADLINE_EXTENDED_ALL",
          entity: "Task",
          entityId: task.id,
          oldValue: { dueDate: task.dueDate.toISOString() },
          newValue: {
            extendedDueDate: newDueDate.toISOString(),
            updatedAssignments: unsubmitted.length,
          },
          reason: reason || null,
        },
      });

      return {
        status: "success",
        message: `Extended deadline for ${unsubmitted.length} unsubmitted ${unsubmitted.length === 1 ? "assignment" : "assignments"}.`,
      };
    }
  );

  if (result.status === "success") {
    revalidateTaskRoutes();
  }

  return result;
}

/**
 * Admin-only: soft-deletes a task (hides it from active views while preserving history).
 */
export async function softDeleteTaskAction(
  _prevState: TaskActionState,
  formData: FormData
): Promise<TaskActionState> {
  const authResult = await authorizeAdmin();
  if (!authResult.ok) return authResult.state;

  const parsed = softDeleteSchema.safeParse({
    taskId: formData.get("taskId"),
    reason: formData.get("reason") || undefined,
  });

  if (!parsed.success) {
    return { status: "error", message: "Invalid task delete request." };
  }

  const { taskId, reason } = parsed.data;
  const deletedAt = new Date();

  const result = await prisma.$transaction(
    async (tx): Promise<TaskActionState> => {
      const existing = await tx.task.findUnique({
        where: { id: taskId },
        select: { id: true, title: true, deletedAt: true },
      });

      if (!existing || existing.deletedAt) {
        return { status: "error", message: "Task not found or already deleted." };
      }

      await tx.task.update({
        where: { id: existing.id },
        data: { deletedAt },
      });

      await tx.auditLog.create({
        data: {
          actorId: authResult.admin.id,
          action: "TASK_SOFT_DELETED",
          entity: "Task",
          entityId: existing.id,
          oldValue: { deletedAt: null },
          newValue: { deletedAt: deletedAt.toISOString() },
          reason: reason || null,
        },
      });

      return {
        status: "success",
        message: `Task "${existing.title}" deleted (history preserved).`,
      };
    }
  );

  if (result.status === "success") {
    revalidateTaskRoutes();
  }

  return result;
}

/**
 * Admin-only: overrides an assignment's status with a required reason and
 * recalculates or waives any unpaid automatic penalty. PAID penalties are
 * never changed automatically.
 */
export async function overrideAssignmentStatusAction(
  _prevState: TaskActionState,
  formData: FormData
): Promise<TaskActionState> {
  const authResult = await authorizeAdmin();
  if (!authResult.ok) return authResult.state;

  const parsed = overrideStatusSchema.safeParse({
    assignmentId: formData.get("assignmentId"),
    targetStatus: formData.get("targetStatus"),
    reason: formData.get("reason"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Please fix the highlighted fields.",
      fieldErrors: extractFieldErrors(parsed.error),
    };
  }

  const { assignmentId, targetStatus, reason } = parsed.data;
  const now = new Date();
  const [settings, activeRules] = await Promise.all([
    getSystemSettings(),
    prisma.penaltyRule.findMany({ where: { isActive: true } }),
  ]);

  const result = await prisma.$transaction(
    async (tx): Promise<TaskActionState> => {
      const assignment = await tx.taskAssignment.findUnique({
        where: { id: assignmentId },
        include: {
          task: true,
          user: { select: { id: true, name: true, isActive: true } },
        },
      });

      if (!assignment || assignment.task.deletedAt) {
        return { status: "error", message: "Assignment not found." };
      }

      const timing = calculateAssignmentStatus({
        dueDate: assignment.task.dueDate,
        extendedDueDate: assignment.extendedDueDate,
        taskGraceMinutes: assignment.task.graceMinutes,
        defaultGraceMinutes: settings.defaultGraceMinutes,
        lateWindowHours: settings.lateWindowHours,
        submittedAt: assignment.submittedAt,
        storedStatus: assignment.status,
        now,
      });

      await tx.taskAssignment.update({
        where: { id: assignment.id },
        data: {
          status: targetStatus,
          adminNote: reason,
          ...(targetStatus === AssignmentStatus.PENDING
            ? { submittedAt: null }
            : {}),
        },
      });

      let penaltySummary = "no unpaid penalty changed";

      if (
        targetStatus === AssignmentStatus.ON_TIME ||
        targetStatus === AssignmentStatus.PENDING
      ) {
        const waived = await waiveUnpaidAutoPenaltyInTx(tx, {
          assignmentId: assignment.id,
          actorId: authResult.admin.id,
          waiveReason: `Admin override to ${targetStatus}: ${reason}`,
        });
        if (waived) {
          penaltySummary = `waived unpaid penalty (${waived.amount} ${settings.penaltyUnit})`;
        }
      } else {
        const applied = await applyAutomaticPenaltyInTx(tx, {
          assignmentId: assignment.id,
          userId: assignment.user.id,
          userIsActive: assignment.user.isActive,
          taskTitle: assignment.task.title,
          type: targetStatus === AssignmentStatus.LATE ? "LATE" : "MISSED",
          hoursLate: timing.hoursLate,
          taskCustomLatePenalty: assignment.task.customLatePenalty,
          taskCustomMissedPenalty: assignment.task.customMissedPenalty,
          settings,
          activeRules,
          updateExistingUnpaid: true,
          updatedById: authResult.admin.id,
        });
        if (applied) {
          penaltySummary = `penalty set to ${applied.amount} ${settings.penaltyUnit}`;
        }
      }

      await tx.auditLog.create({
        data: {
          actorId: authResult.admin.id,
          action: "ASSIGNMENT_STATUS_OVERRIDDEN",
          entity: "TaskAssignment",
          entityId: assignment.id,
          oldValue: {
            status: assignment.status,
            submittedAt: assignment.submittedAt?.toISOString() ?? null,
          },
          newValue: {
            status: targetStatus,
            penaltySummary,
          },
          reason,
        },
      });

      return {
        status: "success",
        message: `Overrode ${assignment.user.name} to ${targetStatus} (${penaltySummary}).`,
      };
    }
  );

  if (result.status === "success") {
    revalidateTaskRoutes();
  }

  return result;
}
