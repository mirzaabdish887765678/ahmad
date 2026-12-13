import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Coins,
  ListChecks,
} from "lucide-react";
import { PenaltyStatus, Role } from "@prisma/client";
import { computePerformanceMetrics, formatPercent } from "@/lib/analytics";
import { requireAdminPage } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { getSystemSettings } from "@/lib/settings";
import { calculateAssignmentStatus } from "@/lib/task-status";
import { formatDurationCompact, formatKarachiDateTime } from "@/lib/time";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

function formatAuditActionLabel(action: string): string {
  return action
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export default async function AdminDashboardPage() {
  const user = await requireAdminPage();
  if (!user) {
    return null;
  }

  const now = new Date();
  const [settings, assignments, unpaidAggregate, activeMemberCount, recentLogs] =
    await Promise.all([
      getSystemSettings(),
      prisma.taskAssignment.findMany({
        where: {
          task: { deletedAt: null },
        },
        include: {
          task: {
            select: {
              id: true,
              title: true,
              category: true,
              dueDate: true,
              graceMinutes: true,
            },
          },
          user: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
        },
      }),
      prisma.penalty.aggregate({
        where: { status: PenaltyStatus.UNPAID },
        _sum: { amount: true },
        _count: { _all: true },
      }),
      prisma.user.count({
        where: { role: Role.MEMBER, isActive: true },
      }),
      prisma.auditLog.findMany({
        orderBy: { createdAt: "desc" },
        take: 10,
        include: {
          actor: {
            select: {
              name: true,
            },
          },
        },
      }),
    ]);

  const evaluated = assignments.map((assignment) => ({
    assignment,
    timing: calculateAssignmentStatus({
      dueDate: assignment.task.dueDate,
      extendedDueDate: assignment.extendedDueDate,
      taskGraceMinutes: assignment.task.graceMinutes,
      defaultGraceMinutes: settings.defaultGraceMinutes,
      lateWindowHours: settings.lateWindowHours,
      submittedAt: assignment.submittedAt,
      storedStatus: assignment.status,
      now,
    }),
  }));

  const metrics = computePerformanceMetrics(
    evaluated.map(({ timing }) => ({
      status: timing.status,
      isOverdue: timing.isOverdue,
    }))
  );

  const overdueAssignments = evaluated
    .filter(({ timing }) => timing.isOverdue)
    .sort(
      (a, b) =>
        a.timing.onTimeCutoff.getTime() - b.timing.onTimeCutoff.getTime()
    );

  const topOverdue = overdueAssignments.slice(0, 10);
  const unpaidTotal = unpaidAggregate._sum.amount ?? 0;
  const unpaidCount = unpaidAggregate._count._all;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Admin Dashboard</h1>
          <p className="text-sm text-muted-foreground">
            Signed in as {user.name} ({user.email}) — Times shown in
            Asia/Karachi
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/admin/tasks" className={buttonVariants({ size: "sm" })}>
            Manage Tasks
          </Link>
          <Link
            href="/admin/members"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            Members
          </Link>
          <Link
            href="/admin/penalties"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            Penalties
          </Link>
          <Link
            href="/admin/reports"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            Reports
          </Link>
          <Link
            href="/admin/settings"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            Settings
          </Link>
          <Link
            href="/admin/audit"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            Audit Log
          </Link>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Team Status Counts</span>
              <ListChecks className="size-4 text-muted-foreground" />
            </CardDescription>
            <CardTitle className="text-3xl">
              {metrics.total}{" "}
              <span className="text-sm font-normal text-muted-foreground">
                assignments
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-1.5 text-xs">
            <Badge variant="secondary">Pending: {metrics.pending}</Badge>
            <Badge variant="default">On Time: {metrics.onTime}</Badge>
            <Badge variant="outline">Late: {metrics.late}</Badge>
            <Badge variant="destructive">Missed: {metrics.missed}</Badge>
          </CardContent>
        </Card>

        <Card className={metrics.overdue > 0 ? "border-amber-500/50" : undefined}>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Overdue Assignments</span>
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
              ? "Past on-time cutoff (late window still open)"
              : "No overdue assignments right now"}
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
              href="/admin/penalties"
              className="inline-flex items-center gap-1 underline-offset-4 hover:underline"
            >
              {unpaidCount} unpaid record{unpaidCount === 1 ? "" : "s"} across
              team
              <ArrowRight className="size-3" />
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Team Performance</span>
              <BarChart3 className="size-4 text-muted-foreground" />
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
              {activeMemberCount} active member
              {activeMemberCount === 1 ? "" : "s"} · {metrics.finishedCount}{" "}
              finished task{metrics.finishedCount === 1 ? "" : "s"}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Overdue Assignments & Recent Activity */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <div>
                <CardTitle>Overdue Assignments</CardTitle>
                <CardDescription>
                  Pending tasks past their on-time cutoff (sorted oldest first).
                </CardDescription>
              </div>
              <Link
                href="/admin/tasks"
                className={buttonVariants({ variant: "ghost", size: "sm" })}
              >
                View Tasks
              </Link>
            </div>
          </CardHeader>
          <CardContent>
            {topOverdue.length === 0 ? (
              <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                No overdue assignments across the team right now.
              </div>
            ) : (
              <ul className="space-y-3">
                {topOverdue.map(({ assignment, timing }) => (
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
                        <Badge variant="destructive">Overdue</Badge>
                        {assignment.extendedDueDate ? (
                          <Badge variant="outline">Extended</Badge>
                        ) : null}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {assignment.user.name} · On-time cutoff:{" "}
                        {formatKarachiDateTime(timing.onTimeCutoff)}
                      </p>
                    </div>
                    <div className="shrink-0 text-xs font-medium text-amber-700 dark:text-amber-400 sm:text-right">
                      {formatDurationCompact(timing.msUntilMissedCutoff)} left in
                      late window
                    </div>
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
                  <Activity className="size-4 text-muted-foreground" />
                  Recent Activity
                </CardTitle>
                <CardDescription>
                  Latest administrator actions from the audit log.
                </CardDescription>
              </div>
              <Link
                href="/admin/audit"
                className={buttonVariants({ variant: "ghost", size: "sm" })}
              >
                Full Audit Log
              </Link>
            </div>
          </CardHeader>
          <CardContent>
            {recentLogs.length === 0 ? (
              <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                No recent administrator activity yet.
              </div>
            ) : (
              <ul className="space-y-3">
                {recentLogs.map((log) => (
                  <li
                    key={log.id}
                    className="flex flex-col gap-1 rounded-lg border p-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="secondary">
                          {formatAuditActionLabel(log.action)}
                        </Badge>
                        <span className="text-xs text-muted-foreground">
                          {log.entity}
                        </span>
                      </div>
                      <span className="text-xs text-muted-foreground">
                        {formatKarachiDateTime(log.createdAt)}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      By{" "}
                      <span className="font-medium text-foreground">
                        {log.actor.name}
                      </span>
                      {log.reason ? ` — "${log.reason}"` : ""}
                    </p>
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
