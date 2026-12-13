import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Role } from "@prisma/client";
import { requirePageSession } from "@/lib/auth-helpers";
import { AppShell } from "@/components/app-shell";

async function DashboardGate({ children }: { children: React.ReactNode }) {
  const user = await requirePageSession();

  if (user.role === Role.ADMIN) {
    redirect("/admin");
  }

  return <AppShell user={user}>{children}</AppShell>;
}

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">
          Loading dashboard...
        </main>
      }
    >
      <DashboardGate>{children}</DashboardGate>
    </Suspense>
  );
}
