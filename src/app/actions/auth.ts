"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { APIError } from "better-auth";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { AuthError, requireActionSession } from "@/lib/auth-helpers";

const changePasswordSchema = z
  .object({
    currentPassword: z
      .string()
      .min(1, "Current password is required."),
    newPassword: z
      .string()
      .min(8, "New password must be at least 8 characters.")
      .max(128, "New password must be at most 128 characters."),
    confirmPassword: z
      .string()
      .min(1, "Please confirm your new password."),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "New password and confirmation do not match.",
    path: ["confirmPassword"],
  })
  .refine((data) => data.newPassword !== data.currentPassword, {
    message: "New password must be different from your current password.",
    path: ["newPassword"],
  });

export type ChangePasswordState = {
  status: "idle" | "success" | "error";
  message?: string;
  fieldErrors?: {
    currentPassword?: string;
    newPassword?: string;
    confirmPassword?: string;
  };
};

export async function changeOwnPasswordAction(
  _prevState: ChangePasswordState,
  formData: FormData
): Promise<ChangePasswordState> {
  try {
    await requireActionSession();
  } catch (error) {
    if (error instanceof AuthError) {
      return { status: "error", message: error.message };
    }
    return { status: "error", message: "Authentication check failed." };
  }

  const parsed = changePasswordSchema.safeParse({
    currentPassword: formData.get("currentPassword"),
    newPassword: formData.get("newPassword"),
    confirmPassword: formData.get("confirmPassword"),
  });

  if (!parsed.success) {
    const fieldErrors: ChangePasswordState["fieldErrors"] = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path[0];
      if (
        (key === "currentPassword" ||
          key === "newPassword" ||
          key === "confirmPassword") &&
        !fieldErrors[key]
      ) {
        fieldErrors[key] = issue.message;
      }
    }
    return {
      status: "error",
      message: "Please fix the highlighted fields.",
      fieldErrors,
    };
  }

  try {
    await auth.api.changePassword({
      body: {
        currentPassword: parsed.data.currentPassword,
        newPassword: parsed.data.newPassword,
        revokeOtherSessions: true,
      },
      headers: await headers(),
    });

    return {
      status: "success",
      message: "Password updated successfully. Other sessions have been signed out.",
    };
  } catch (error) {
    if (error instanceof APIError) {
      if (error.statusCode === 429) {
        return {
          status: "error",
          message: "Too many attempts. Please wait a minute and try again.",
        };
      }
      const rawMessage = error.message || "Unable to change password.";
      if (
        rawMessage.toLowerCase().includes("invalid password") ||
        error.body?.code === "INVALID_PASSWORD"
      ) {
        return {
          status: "error",
          message: "Current password is incorrect.",
          fieldErrors: { currentPassword: "Current password is incorrect." },
        };
      }
      return { status: "error", message: rawMessage };
    }

    return {
      status: "error",
      message: "An unexpected error occurred while updating your password.",
    };
  }
}

export async function signOutAction(): Promise<void> {
  await auth.api.signOut({
    headers: await headers(),
  });
  redirect("/login");
}
