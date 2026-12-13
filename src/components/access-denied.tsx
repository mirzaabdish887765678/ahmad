import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

type AccessDeniedProps = {
  backHref?: string;
};

export function AccessDenied({ backHref = "/dashboard" }: AccessDeniedProps) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-muted/20 px-4 py-12">
      <Card className="w-full max-w-md text-center">
        <CardHeader className="items-center space-y-2">
          <div className="flex size-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
            <ShieldAlert className="size-6" />
          </div>
          <CardTitle className="text-xl">Access Denied</CardTitle>
          <CardDescription>
            You do not have permission to view administrator pages.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Link href={backHref} className={buttonVariants({ variant: "default" })}>
            Go to Your Dashboard
          </Link>
        </CardContent>
      </Card>
    </main>
  );
}
