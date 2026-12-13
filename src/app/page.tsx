import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser, getDashboardPath } from "@/lib/auth-helpers";

async function HomeRedirect() {
  const user = await getCurrentUser();

  if (user) {
    return redirect(getDashboardPath(user.role));
  }

  return redirect("/login");
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">
          Loading...
        </main>
      }
    >
      <HomeRedirect />
    </Suspense>
  );
}
