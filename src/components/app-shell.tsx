import Link from "next/link";
import { Role } from "@prisma/client";
import { LogOut, ShieldCheck, UserCircle } from "lucide-react";
import { signOutAction } from "@/app/actions/auth";
import type { AuthenticatedUser } from "@/lib/auth-helpers";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type AppShellProps = {
  user: AuthenticatedUser;
  children: React.ReactNode;
};

export function AppShell({ user, children }: AppShellProps) {
  const isAdmin = user.role === Role.ADMIN;
  const homeHref = isAdmin ? "/admin" : "/dashboard";

  return (
    <div className="min-h-screen bg-muted/20">
      <header className="border-b bg-background">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <Link
              href={homeHref}
              className="flex items-center gap-2 text-lg font-semibold tracking-tight"
            >
              <ShieldCheck className="size-5" />
              <span>TaskPulse</span>
            </Link>

            <nav className="flex flex-wrap items-center gap-1">
              <Link
                href={homeHref}
                className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}
              >
                {isAdmin ? "Admin Dashboard" : "Dashboard"}
              </Link>
              {isAdmin ? (
                <>
                  <Link
                    href="/admin/members"
                    className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}
                  >
                    Members
                  </Link>
                  <Link
                    href="/admin/tasks"
                    className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}
                  >
                    Tasks
                  </Link>
                  <Link
                    href="/admin/penalties"
                    className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}
                  >
                    Penalties
                  </Link>
                  <Link
                    href="/admin/reports"
                    className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}
                  >
                    Reports
                  </Link>
                  <Link
                    href="/admin/settings"
                    className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}
                  >
                    Settings
                  </Link>
                  <Link
                    href="/admin/audit"
                    className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}
                  >
                    Audit Log
                  </Link>
                </>
              ) : (
                <>
                  <Link
                    href="/tasks"
                    className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}
                  >
                    My Tasks
                  </Link>
                  <Link
                    href="/penalties"
                    className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}
                  >
                    My Penalties
                  </Link>
                </>
              )}
              <Link
                href="/profile"
                className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}
              >
                Profile &amp; Password
              </Link>
            </nav>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 text-sm">
              <UserCircle className="size-4 text-muted-foreground" />
              <span className="font-medium">{user.name}</span>
              <Badge variant={isAdmin ? "default" : "secondary"}>
                {user.role}
              </Badge>
            </div>

            <form action={signOutAction}>
              <Button type="submit" variant="outline" size="sm">
                <LogOut className="size-3.5" />
                Sign out
              </Button>
            </form>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">{children}</main>
    </div>
  );
}
