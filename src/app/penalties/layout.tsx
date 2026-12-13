import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Role } from "@prisma/client";
import { requirePageSession } from "@/lib/auth-helpers";
import { AppShell } from "@/components/app-shell";

async function PenaltiesGate({ children }: { children: React.ReactNode }) {
  const user = await requirePageSession();

  if (user.role === Role.ADMIN) {
    redirect("/admin/penalties");
  }

  return <AppShell user={user}>{children}</AppShell>;
}

export default function MemberPenaltiesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">
          Loading penalties...
        </main>
      }
    >
      <PenaltiesGate>{children}</PenaltiesGate>
    </Suspense>
  );
}
