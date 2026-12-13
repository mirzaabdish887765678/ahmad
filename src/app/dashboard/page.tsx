import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Clock,
  Coins,
} from "lucide-react";
import { AssignmentStatus, PenaltyStatus, Role } from "@prisma/client";
import { computePerformanceMetrics, formatPercent } from "@/lib/analytics";
import { requirePageSession } from "@/lib/auth-helpers";
import {
  buildTimeLeftLabel,
  getAndSyncMemberAssignments,
} from "@/lib/member-assignments";
import { prisma } from "@/lib/prisma";
import { formatKarachiDateTime } from "@/lib/time";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default async function MemberDashboardPage() {
  const user = await requirePageSession();
  if (user.role !== Role.MEMBER) {
    return null;
  }

  const { settings, evaluated } = await getAndSyncMemberAssignments({
    userId: user.id,
    userIsActive: user.isActive,
  });

  const unpaidAggregate = await prisma.penalty.aggregate({
    where: {
      userId: user.id,
      status: PenaltyStatus.UNPAID,
    },
    _sum: { amount: true },
    _count: { _all: true },
  });

  const unpaidTotal = unpaidAggregate._sum.amount ?? 0;
  const unpaidCount = unpaidAggregate._count._all;

  const metrics = computePerformanceMetrics(
    evaluated.map(({ timing }) => ({
      status: timing.status,
      isOverdue: timing.isOverdue,
    }))
  );

  const pendingSortedByDeadline = evaluated
    .filter(({ timing }) => timing.status === AssignmentStatus.PENDING)
    .sort(
      (a, b) =>
        a.timing.effectiveDeadline.getTime() -
        b.timing.effectiveDeadline.getTime()
    );

  // Overdue items appear first in the actionable Pending & Overdue list.
  const pendingAndOverdue = [...pendingSortedByDeadline].sort((a, b) => {
    if (a.timing.isOverdue !== b.timing.isOverdue) {
      return a.timing.isOverdue ? -1 : 1;
    }
    return (
      a.timing.effectiveDeadline.getTime() -
      b.timing.effectiveDeadline.getTime()
    );
  });

  const nearestDeadlines = pendingSortedByDeadline.slice(0, 5);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Member Dashboard</h1>
          <p className="text-sm text-muted-foreground">
            Welcome, {user.name} ({user.email}) — Times shown in Asia/Karachi
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/tasks" className={buttonVariants({ size: "sm" })}>
            My Tasks
          </Link>
          <Link
            href="/penalties"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            My Penalties
          </Link>
          <Link
            href="/profile"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            Profile &amp; Password
          </Link>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Pending Tasks</span>
              <Clock className="size-4 text-muted-foreground" />
            </CardDescription>
            <CardTitle className="text-3xl">{metrics.pending}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {metrics.total === 0
              ? "No tasks assigned yet"
              : `${metrics.total} total assigned`}
          </CardContent>
        </Card>

        <Card className={metrics.overdue > 0 ? "border-amber-500/50" : undefined}>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Overdue Tasks</span>
              <AlertTriangle
                className={
                  metrics.overdue > 0
                    ? "size-4 text-amber-600"
                    : "size-4 text-muted-foreground"
                }
              />
            </CardDescription>
            <CardTitle className="text-3xl">{metrics.overdue}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {metrics.overdue > 0
              ? "Past on-time cutoff — submit before late window ends"
              : "All pending tasks are on track"}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Unpaid Penalties</span>
              <Coins className="size-4 text-muted-foreground" />
            </CardDescription>
            <CardTitle className="text-3xl">
              {unpaidTotal}{" "}
              <span className="text-base font-medium text-muted-foreground">
                {settings.penaltyUnit}
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            <Link
              href="/penalties"
              className="inline-flex items-center gap-1 underline-offset-4 hover:underline"
            >
              {unpaidCount} unpaid record{unpaidCount === 1 ? "" : "s"}
              <ArrowRight className="size-3" />
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Own Performance</span>
              <CheckCircle2 className="size-4 text-muted-foreground" />
            </CardDescription>
            <CardTitle className="text-2xl">
              {formatPercent(metrics.punctualityRate)}{" "}
              <span className="text-xs font-normal text-muted-foreground">
                punctuality
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-xs text-muted-foreground">
            <div>
              Completion:{" "}
              <span className="font-medium text-foreground">
                {formatPercent(metrics.completionRate)}
              </span>
            </div>
            <div>
              {metrics.finishedCount === 0
                ? "No finished tasks yet (pending excluded)"
                : `${metrics.onTime} on time · ${metrics.late} late · ${metrics.missed} missed`}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Actionable Lists */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <div>
                <CardTitle>Pending &amp; Overdue Tasks</CardTitle>
                <CardDescription>
                  Tasks waiting for your submission (overdue shown first).
                </CardDescription>
              </div>
              <Link
                href="/tasks"
                className={buttonVariants({ variant: "ghost", size: "sm" })}
              >
                Open All
              </Link>
            </div>
          </CardHeader>
          <CardContent>
            {pendingAndOverdue.length === 0 ? (
              <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                You have no pending or overdue tasks right now.
              </div>
            ) : (
              <ul className="space-y-3">
                {pendingAndOverdue.map(({ assignment, timing }) => (
                  <li
                    key={assignment.id}
                    className="flex flex-col gap-2 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium break-words">
                          {assignment.task.title}
                        </span>
                        <Badge variant="outline">{assignment.task.category}</Badge>
                        {timing.isOverdue ? (
                          <Badge variant="destructive">Overdue</Badge>
                        ) : (
                          <Badge variant="secondary">Pending</Badge>
                        )}
                        {assignment.extendedDueDate ? (
                          <Badge variant="outline">Extended</Badge>
                        ) : null}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Due: {formatKarachiDateTime(timing.effectiveDeadline)} ·{" "}
                        {buildTimeLeftLabel(timing)}
                      </p>
                    </div>
                    <Link
                      href="/tasks"
                      className={buttonVariants({
                        variant: timing.isOverdue ? "default" : "outline",
                        size: "sm",
                      })}
                    >
                      Submit
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <CalendarClock className="size-4 text-muted-foreground" />
                  Nearest Deadlines
                </CardTitle>
                <CardDescription>
                  Upcoming effective deadlines in Pakistan time (Asia/Karachi).
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {nearestDeadlines.length === 0 ? (
              <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                No upcoming deadlines right now.
              </div>
            ) : (
              <ul className="space-y-3">
                {nearestDeadlines.map(({ assignment, timing }) => (
                  <li
                    key={assignment.id}
                    className="flex flex-col gap-1 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium break-words">
                          {assignment.task.title}
                        </span>
                        {timing.isOverdue ? (
                          <Badge variant="destructive">Overdue</Badge>
                        ) : null}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        On-time cutoff:{" "}
                        {formatKarachiDateTime(timing.onTimeCutoff)}
                      </p>
                    </div>
                    <div className="shrink-0 text-xs font-medium text-muted-foreground sm:text-right">
                      {buildTimeLeftLabel(timing)}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
