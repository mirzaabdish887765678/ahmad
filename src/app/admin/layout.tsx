import { Suspense } from "react";
import { Role } from "@prisma/client";
import { requirePageSession } from "@/lib/auth-helpers";
import { AccessDenied } from "@/components/access-denied";
import { AppShell } from "@/components/app-shell";

async function AdminGate({ children }: { children: React.ReactNode }) {
  const user = await requirePageSession();

  if (user.role !== Role.ADMIN) {
    return <AccessDenied backHref="/dashboard" />;
  }

  return <AppShell user={user}>{children}</AppShell>;
}

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">
          Checking access...
        </main>
      }
    >
      <AdminGate>{children}</AdminGate>
    </Suspense>
  );
}
