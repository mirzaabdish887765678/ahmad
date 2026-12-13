import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser, getDashboardPath } from "@/lib/auth-helpers";
import { LoginForm } from "@/components/login-form";

type LoginPageProps = {
  searchParams: Promise<{
    next?: string;
    error?: string;
  }>;
};

async function LoginContent({ searchParams }: LoginPageProps) {
  const user = await getCurrentUser();
  if (user) {
    redirect(getDashboardPath(user.role));
  }

  const params = await searchParams;
  const initialNotice =
    params.error === "deactivated"
      ? "Your account is deactivated. Please contact an administrator."
      : null;

  return <LoginForm initialNotice={initialNotice} nextPath={params.next} />;
}

export default function LoginPage({ searchParams }: LoginPageProps) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-muted/20 px-4 py-12">
      <Suspense
        fallback={
          <div className="text-sm text-muted-foreground">
            Loading sign-in form...
          </div>
        }
      >
        <LoginContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
