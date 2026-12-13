import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Role } from "@prisma/client";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export type AuthenticatedUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
  isActive: boolean;
};

export class AuthError extends Error {
  readonly code: "UNAUTHORIZED" | "FORBIDDEN";

  constructor(code: "UNAUTHORIZED" | "FORBIDDEN", message: string) {
    super(message);
    this.name = "AuthError";
    this.code = code;
  }
}

/**
 * Returns the home dashboard path for the given user role.
 */
export function getDashboardPath(role: Role): string {
  return role === Role.ADMIN ? "/admin" : "/dashboard";
}

/**
 * Reads the current Better Auth session and verifies in PostgreSQL
 * that the user still exists and is active. Ends lingering sessions
 * for deactivated users.
 */
export const getCurrentUser = cache(
  async (): Promise<AuthenticatedUser | null> => {
    const session = await auth.api.getSession({
      headers: await headers(),
    });

  if (!session?.user?.id) {
    return null;
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      isActive: true,
    },
  });

  if (!user || !user.isActive) {
    await prisma.session.deleteMany({
      where: { userId: session.user.id },
    });
    return null;
  }

    return user;
  }
);

/**
 * Server Component guard: requires an active signed-in user or redirects to /login.
 */
export async function requirePageSession(): Promise<AuthenticatedUser> {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  return user;
}

/**
 * Server Component guard: requires an active ADMIN user or redirects to /login
 * if unauthenticated. Returns null when authenticated as non-ADMIN so admin
 * pages can bail out before querying or rendering any admin data alongside
 * AdminLayout's AccessDenied screen.
 */
export async function requireAdminPage(): Promise<AuthenticatedUser | null> {
  const user = await requirePageSession();
  if (user.role !== Role.ADMIN) {
    return null;
  }
  return user;
}

/**
 * Server Action guard: requires an active signed-in user or throws AuthError.
 */
export async function requireActionSession(): Promise<AuthenticatedUser> {
  const user = await getCurrentUser();
  if (!user) {
    throw new AuthError(
      "UNAUTHORIZED",
      "Your session has expired. Please sign in again."
    );
  }
  return user;
}

/**
 * Server Action guard: requires an active ADMIN user or throws AuthError.
 */
export async function requireActionAdmin(): Promise<AuthenticatedUser> {
  const user = await requireActionSession();
  if (user.role !== Role.ADMIN) {
    throw new AuthError(
      "FORBIDDEN",
      "You do not have permission to perform this action."
    );
  }
  return user;
}
