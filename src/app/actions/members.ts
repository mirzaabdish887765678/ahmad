"use server";

import { revalidatePath } from "next/cache";
import { Prisma, Role } from "@prisma/client";
import { hashPassword } from "better-auth/crypto";
import { z } from "zod";
import {
  AuthError,
  type AuthenticatedUser,
  requireActionAdmin,
} from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";

export type MemberActionState = {
  status: "idle" | "success" | "error";
  message?: string;
  fieldErrors?: Record<string, string>;
};

const nameSchema = z
  .string()
  .trim()
  .min(1, "Name is required.")
  .max(100, "Name must be at most 100 characters.");

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email("Please enter a valid email address.")
  .max(255, "Email must be at most 255 characters.");

const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters.")
  .max(128, "Password must be at most 128 characters.");

const roleSchema = z.nativeEnum(Role, {
  message: "Role must be ADMIN or MEMBER.",
});

const createMemberSchema = z.object({
  name: nameSchema,
  email: emailSchema,
  temporaryPassword: passwordSchema,
  role: roleSchema,
});

const updateMemberSchema = z.object({
  userId: z.string().trim().min(1, "User ID is required."),
  name: nameSchema,
  email: emailSchema,
  role: roleSchema,
});

const toggleMemberActiveSchema = z.object({
  userId: z.string().trim().min(1, "User ID is required."),
  nextIsActive: z.enum(["true", "false"]).transform((val) => val === "true"),
});

const resetMemberPasswordSchema = z.object({
  userId: z.string().trim().min(1, "User ID is required."),
  temporaryPassword: passwordSchema,
});

function extractFieldErrors(error: z.ZodError): Record<string, string> {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path[0];
    if (typeof key === "string" && !fieldErrors[key]) {
      fieldErrors[key] = issue.message;
    }
  }
  return fieldErrors;
}

async function authorizeAdmin(): Promise<
  | { ok: true; admin: AuthenticatedUser }
  | { ok: false; state: MemberActionState }
> {
  try {
    const admin = await requireActionAdmin();
    return { ok: true, admin };
  } catch (error) {
    if (error instanceof AuthError) {
      return {
        ok: false,
        state: { status: "error", message: error.message },
      };
    }
    return {
      ok: false,
      state: { status: "error", message: "Authentication check failed." },
    };
  }
}

async function hasOtherActiveAdmin(
  tx: Prisma.TransactionClient,
  excludeUserId: string
): Promise<boolean> {
  const count = await tx.user.count({
    where: {
      role: Role.ADMIN,
      isActive: true,
      id: { not: excludeUserId },
    },
  });
  return count > 0;
}

function isUniqueEmailViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

/**
 * Admin-only: creates a new user account with a temporary credential password
 * and records an audit log entry (never storing passwords or hashes).
 */
export async function createMemberAction(
  _prevState: MemberActionState,
  formData: FormData
): Promise<MemberActionState> {
  const authResult = await authorizeAdmin();
  if (!authResult.ok) {
    return authResult.state;
  }

  const parsed = createMemberSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    temporaryPassword: formData.get("temporaryPassword"),
    role: formData.get("role"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Please fix the highlighted fields.",
      fieldErrors: extractFieldErrors(parsed.error),
    };
  }

  const { name, email, temporaryPassword, role } = parsed.data;

  const existing = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });

  if (existing) {
    return {
      status: "error",
      message: "A user with this email already exists.",
      fieldErrors: { email: "A user with this email already exists." },
    };
  }

  const passwordHash = await hashPassword(temporaryPassword);

  try {
    await prisma.$transaction(async (tx) => {
      const createdUser = await tx.user.create({
        data: {
          name,
          email,
          emailVerified: true,
          role,
          isActive: true,
        },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          isActive: true,
        },
      });

      await tx.account.create({
        data: {
          userId: createdUser.id,
          providerId: "credential",
          accountId: createdUser.id,
          password: passwordHash,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: authResult.admin.id,
          action: "MEMBER_CREATED",
          entity: "User",
          entityId: createdUser.id,
          oldValue: Prisma.JsonNull,
          newValue: {
            name: createdUser.name,
            email: createdUser.email,
            role: createdUser.role,
            isActive: createdUser.isActive,
          },
        },
      });
    });
  } catch (error) {
    if (isUniqueEmailViolation(error)) {
      return {
        status: "error",
        message: "A user with this email already exists.",
        fieldErrors: { email: "A user with this email already exists." },
      };
    }
    return {
      status: "error",
      message: "Unable to create member. Please try again.",
    };
  }

  revalidatePath("/admin/members");
  revalidatePath("/admin");

  return {
    status: "success",
    message: `Member "${name}" (${email}) created successfully.`,
  };
}

/**
 * Admin-only: updates a member's name, email, or role. Prevents demoting the
 * last active admin to MEMBER.
 */
export async function updateMemberAction(
  _prevState: MemberActionState,
  formData: FormData
): Promise<MemberActionState> {
  const authResult = await authorizeAdmin();
  if (!authResult.ok) {
    return authResult.state;
  }

  const parsed = updateMemberSchema.safeParse({
    userId: formData.get("userId"),
    name: formData.get("name"),
    email: formData.get("email"),
    role: formData.get("role"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Please fix the highlighted fields.",
      fieldErrors: extractFieldErrors(parsed.error),
    };
  }

  const { userId, name, email, role } = parsed.data;

  try {
    const result = await prisma.$transaction(
      async (tx): Promise<MemberActionState> => {
        const existing = await tx.user.findUnique({
          where: { id: userId },
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            isActive: true,
          },
        });

        if (!existing) {
          return { status: "error", message: "Member not found." };
        }

        if (
          existing.role === Role.ADMIN &&
          existing.isActive &&
          role === Role.MEMBER
        ) {
          const anotherAdminExists = await hasOtherActiveAdmin(
            tx,
            existing.id
          );
          if (!anotherAdminExists) {
            return {
              status: "error",
              message: "Cannot demote the last active admin.",
              fieldErrors: {
                role: "At least one active admin must remain.",
              },
            };
          }
        }

        if (email !== existing.email) {
          const duplicate = await tx.user.findUnique({
            where: { email },
            select: { id: true },
          });
          if (duplicate && duplicate.id !== existing.id) {
            return {
              status: "error",
              message: "Another user already uses this email address.",
              fieldErrors: {
                email: "Another user already uses this email address.",
              },
            };
          }
        }

        if (
          existing.name === name &&
          existing.email === email &&
          existing.role === role
        ) {
          return {
            status: "success",
            message: "No changes were made.",
          };
        }

        const updated = await tx.user.update({
          where: { id: existing.id },
          data: { name, email, role },
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
          },
        });

        await tx.auditLog.create({
          data: {
            actorId: authResult.admin.id,
            action:
              existing.role !== updated.role
                ? "MEMBER_ROLE_CHANGED"
                : "MEMBER_UPDATED",
            entity: "User",
            entityId: updated.id,
            oldValue: {
              name: existing.name,
              email: existing.email,
              role: existing.role,
            },
            newValue: {
              name: updated.name,
              email: updated.email,
              role: updated.role,
            },
          },
        });

        return {
          status: "success",
          message: `Updated "${updated.name}" successfully.`,
        };
      }
    );

    if (result.status === "success") {
      revalidatePath("/admin/members");
      revalidatePath("/admin", "layout");
    }

    return result;
  } catch (error) {
    if (isUniqueEmailViolation(error)) {
      return {
        status: "error",
        message: "Another user already uses this email address.",
        fieldErrors: {
          email: "Another user already uses this email address.",
        },
      };
    }
    return {
      status: "error",
      message: "Unable to update member. Please try again.",
    };
  }
}

/**
 * Admin-only: deactivates or reactivates a member. Deactivation immediately
 * deletes all active sessions for that user. Blocks deactivating the last
 * active admin.
 */
export async function toggleMemberActiveAction(
  _prevState: MemberActionState,
  formData: FormData
): Promise<MemberActionState> {
  const authResult = await authorizeAdmin();
  if (!authResult.ok) {
    return authResult.state;
  }

  const parsed = toggleMemberActiveSchema.safeParse({
    userId: formData.get("userId"),
    nextIsActive: formData.get("nextIsActive"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Invalid status change request.",
    };
  }

  const { userId, nextIsActive } = parsed.data;

  try {
    const result = await prisma.$transaction(
      async (tx): Promise<MemberActionState> => {
        const existing = await tx.user.findUnique({
          where: { id: userId },
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            isActive: true,
          },
        });

        if (!existing) {
          return { status: "error", message: "Member not found." };
        }

        if (existing.isActive === nextIsActive) {
          return {
            status: "success",
            message: `${existing.name} is already ${nextIsActive ? "active" : "deactivated"}.`,
          };
        }

        if (!nextIsActive && existing.role === Role.ADMIN && existing.isActive) {
          const anotherAdminExists = await hasOtherActiveAdmin(
            tx,
            existing.id
          );
          if (!anotherAdminExists) {
            return {
              status: "error",
              message: "Cannot deactivate the last active admin.",
            };
          }
        }

        await tx.user.update({
          where: { id: existing.id },
          data: { isActive: nextIsActive },
        });

        if (!nextIsActive) {
          await tx.session.deleteMany({
            where: { userId: existing.id },
          });
        }

        await tx.auditLog.create({
          data: {
            actorId: authResult.admin.id,
            action: nextIsActive ? "MEMBER_REACTIVATED" : "MEMBER_DEACTIVATED",
            entity: "User",
            entityId: existing.id,
            oldValue: { isActive: existing.isActive },
            newValue: { isActive: nextIsActive },
          },
        });

        return {
          status: "success",
          message: nextIsActive
            ? `Reactivated "${existing.name}".`
            : `Deactivated "${existing.name}" and ended all active sessions.`,
        };
      }
    );

    if (result.status === "success") {
      revalidatePath("/admin/members");
      revalidatePath("/admin", "layout");
    }

    return result;
  } catch {
    return {
      status: "error",
      message: "Unable to update member status. Please try again.",
    };
  }
}

/**
 * Admin-only: sets a new temporary password on the member's credential account
 * and revokes all existing sessions for that member.
 */
export async function resetMemberPasswordAction(
  _prevState: MemberActionState,
  formData: FormData
): Promise<MemberActionState> {
  const authResult = await authorizeAdmin();
  if (!authResult.ok) {
    return authResult.state;
  }

  const parsed = resetMemberPasswordSchema.safeParse({
    userId: formData.get("userId"),
    temporaryPassword: formData.get("temporaryPassword"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Please fix the highlighted fields.",
      fieldErrors: extractFieldErrors(parsed.error),
    };
  }

  const { userId, temporaryPassword } = parsed.data;
  const passwordHash = await hashPassword(temporaryPassword);

  try {
    const result = await prisma.$transaction(
      async (tx): Promise<MemberActionState> => {
        const existing = await tx.user.findUnique({
          where: { id: userId },
          select: { id: true, name: true },
        });

        if (!existing) {
          return { status: "error", message: "Member not found." };
        }

        const credentialAccount = await tx.account.findFirst({
          where: { userId: existing.id, providerId: "credential" },
          select: { id: true },
        });

        if (credentialAccount) {
          await tx.account.update({
            where: { id: credentialAccount.id },
            data: { password: passwordHash },
          });
        } else {
          await tx.account.create({
            data: {
              userId: existing.id,
              providerId: "credential",
              accountId: existing.id,
              password: passwordHash,
            },
          });
        }

        await tx.session.deleteMany({
          where: { userId: existing.id },
        });

        await tx.auditLog.create({
          data: {
            actorId: authResult.admin.id,
            action: "MEMBER_PASSWORD_RESET",
            entity: "User",
            entityId: existing.id,
            oldValue: Prisma.JsonNull,
            newValue: { passwordReset: true, sessionsRevoked: true },
          },
        });

        return {
          status: "success",
          message: `Password reset for "${existing.name}". All existing sessions have been signed out.`,
        };
      }
    );

    if (result.status === "success") {
      revalidatePath("/admin/members");
    }

    return result;
  } catch {
    return {
      status: "error",
      message: "Unable to reset password. Please try again.",
    };
  }
}
