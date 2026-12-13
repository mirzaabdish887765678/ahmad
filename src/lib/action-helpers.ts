import { z } from "zod";
import {
  AuthError,
  type AuthenticatedUser,
  requireActionAdmin,
} from "@/lib/auth-helpers";

export type ActionState = {
  status: "idle" | "success" | "error";
  message?: string;
  fieldErrors?: Record<string, string>;
};

export function extractFieldErrors(error: z.ZodError): Record<string, string> {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path[0];
    if (typeof key === "string" && !fieldErrors[key]) {
      fieldErrors[key] = issue.message;
    }
  }
  return fieldErrors;
}

export async function authorizeAdmin(): Promise<
  { ok: true; admin: AuthenticatedUser } | { ok: false; state: ActionState }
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
