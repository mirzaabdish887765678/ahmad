"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { PenaltyStatus, PenaltyUnit } from "@prisma/client";
import { Download, RotateCcw } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { computePerformanceMetrics, formatPercent } from "@/lib/analytics";
import {
  buildMemberComparisonData,
  buildPenaltyTrendData,
  buildPunctualityTrendData,
  buildStatusBreakdownData,
  filterReportAssignments,
  filterReportPenalties,
  type ReportAssignmentRow,
  type ReportPenaltyRow,
  type TrendGranularity,
} from "@/lib/reports";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export type ReportMemberOption = {
  id: string;
  name: string;
  email: string;
};

type ReportsDashboardProps = {
  assignments: ReportAssignmentRow[];
  penalties: ReportPenaltyRow[];
  members: ReportMemberOption[];
  categories: string[];
  penaltyUnit: PenaltyUnit;
};

const SELECT_CLASSNAME =
  "flex h-9 w-full min-w-0 rounded-lg border border-input bg-transparent px-3 py-1 text-base shadow-xs transition-[color,box-shadow] outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 md:text-sm dark:bg-input/30";

function ChartEmptyState({ message }: { message: string }) {
  return (
    <div className="flex h-[280px] items-center justify-center rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
      {message}
    </div>
  );
}

function ChartLoadingState() {
  return (
    <div className="flex h-[280px] items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">
      Loading chart...
    </div>
  );
}

const emptySubscribe = () => () => {};
const getClientMounted = () => true;
const getServerMounted = () => false;

export function ReportsDashboard({
  assignments,
  penalties,
  members,
  categories,
  penaltyUnit,
}: ReportsDashboardProps) {
  const mounted = useSyncExternalStore(
    emptySubscribe,
    getClientMounted,
    getServerMounted
  );
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [memberId, setMemberId] = useState("ALL");
  const [category, setCategory] = useState("ALL");
  const [granularity, setGranularity] = useState<TrendGranularity>("weekly");

  const filters = useMemo(
    () => ({ fromDate, toDate, memberId, category }),
    [fromDate, toDate, memberId, category]
  );

  const filteredAssignments = useMemo(
    () => filterReportAssignments(assignments, filters),
    [assignments, filters]
  );

  const filteredPenalties = useMemo(
    () => filterReportPenalties(penalties, filters),
    [penalties, filters]
  );

  const summary = useMemo(
    () => computePerformanceMetrics(filteredAssignments),
    [filteredAssignments]
  );

  const nonWaivedPenaltyTotal = useMemo(
    () =>
      filteredPenalties
        .filter((p) => p.status !== PenaltyStatus.WAIVED)
        .reduce((acc, p) => acc + p.amount, 0),
    [filteredPenalties]
  );

  const statusBreakdown = useMemo(
    () => buildStatusBreakdownData(filteredAssignments),
    [filteredAssignments]
  );

  const nonZeroStatusSlices = useMemo(
    () => statusBreakdown.filter((item) => item.value > 0),
    [statusBreakdown]
  );

  const memberComparison = useMemo(
    () => buildMemberComparisonData(filteredAssignments),
    [filteredAssignments]
  );

  const punctualityTrend = useMemo(
    () => buildPunctualityTrendData(filteredAssignments, granularity),
    [filteredAssignments, granularity]
  );

  const penaltyTrend = useMemo(
    () => buildPenaltyTrendData(filteredPenalties, granularity),
    [filteredPenalties, granularity]
  );

  function resetFilters() {
    setFromDate("");
    setToDate("");
    setMemberId("ALL");
    setCategory("ALL");
  }

  const hasActiveFilters =
    Boolean(fromDate) ||
    Boolean(toDate) ||
    memberId !== "ALL" ||
    category !== "ALL";

  const exportQueryString = useMemo(() => {
    const params = new URLSearchParams();
    if (fromDate) params.set("fromDate", fromDate);
    if (toDate) params.set("toDate", toDate);
    if (memberId !== "ALL") params.set("memberId", memberId);
    if (category !== "ALL") params.set("category", category);
    const qs = params.toString();
    return qs ? `?${qs}` : "";
  }, [fromDate, toDate, memberId, category]);

  return (
    <div className="space-y-6">
      {/* Filters Card */}
      <Card>
        <CardHeader className="pb-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>Filters &amp; Export</CardTitle>
              <CardDescription>
                Filter charts by due date range (Asia/Karachi), member, and
                category, or export filtered CSV files.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <a
                href={`/api/admin/export/assignments${exportQueryString}`}
                download
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                <Download className="size-3.5" />
                Export Assignments CSV
              </a>
              <a
                href={`/api/admin/export/penalties${exportQueryString}`}
                download
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                <Download className="size-3.5" />
                Export Penalties CSV
              </a>
              <div className="inline-flex rounded-lg border p-0.5">
                <Button
                  type="button"
                  size="sm"
                  variant={granularity === "weekly" ? "default" : "ghost"}
                  onClick={() => setGranularity("weekly")}
                >
                  Weekly
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={granularity === "monthly" ? "default" : "ghost"}
                  onClick={() => setGranularity("monthly")}
                >
                  Monthly
                </Button>
              </div>
              {hasActiveFilters ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={resetFilters}
                >
                  <RotateCcw className="size-3.5" />
                  Reset
                </Button>
              ) : null}
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1.5">
              <Label htmlFor="reports-from-date">Due Date From</Label>
              <Input
                id="reports-from-date"
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="reports-to-date">Due Date To</Label>
              <Input
                id="reports-to-date"
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="reports-member">Member</Label>
              <select
                id="reports-member"
                className={SELECT_CLASSNAME}
                value={memberId}
                onChange={(e) => setMemberId(e.target.value)}
              >
                <option value="ALL">All members</option>
                {members.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.name} ({member.email})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="reports-category">Category</Label>
              <select
                id="reports-category"
                className={SELECT_CLASSNAME}
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                <option value="ALL">All categories</option>
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Filtered Summary Totals */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Filtered Assignments</CardDescription>
            <CardTitle className="text-3xl">{summary.total}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-1.5 text-xs">
            <Badge variant="default">On Time: {summary.onTime}</Badge>
            <Badge variant="outline">Late: {summary.late}</Badge>
            <Badge variant="destructive">Missed: {summary.missed}</Badge>
            <Badge variant="secondary">Pending: {summary.pending}</Badge>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Completion Rate</CardDescription>
            <CardTitle className="text-3xl">
              {formatPercent(summary.completionRate)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            ({summary.onTime} + {summary.late}) / {summary.finishedCount}{" "}
            finished (pending excluded)
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Punctuality Rate</CardDescription>
            <CardTitle className="text-3xl">
              {formatPercent(summary.punctualityRate)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {summary.onTime} / {summary.finishedCount} finished (pending
            excluded)
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Penalty Total (Waived Excluded)</CardDescription>
            <CardTitle className="text-3xl">
              {nonWaivedPenaltyTotal}{" "}
              <span className="text-base font-medium text-muted-foreground">
                {penaltyUnit}
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Includes UNPAID and PAID penalties matching filters
          </CardContent>
        </Card>
      </div>

      {/* 4 Recharts Graphs */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* 1. Donut Chart: Status Breakdown */}
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>Status Breakdown</CardTitle>
            <CardDescription>
              Share of On Time, Late, Missed, and Pending assignments.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {summary.total === 0 ? (
              <ChartEmptyState message="No assignments match the selected filters." />
            ) : !mounted ? (
              <ChartLoadingState />
            ) : (
              <div className="h-[280px] w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={nonZeroStatusSlices}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={60}
                      outerRadius={95}
                      paddingAngle={2}
                    >
                      {nonZeroStatusSlices.map((entry) => (
                        <Cell key={entry.status} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value) => [`${value} assignment(s)`, "Count"]}
                    />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        {/* 2. Bar Chart: Member Comparison */}
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>Member Comparison</CardTitle>
            <CardDescription>
              Completion rate and punctuality (%) per member (pending excluded).
            </CardDescription>
          </CardHeader>
          <CardContent>
            {memberComparison.length === 0 ? (
              <ChartEmptyState message="No member assignments match the selected filters." />
            ) : !mounted ? (
              <ChartLoadingState />
            ) : (
              <div className="h-[280px] w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={memberComparison}
                    margin={{ top: 10, right: 16, left: 0, bottom: 8 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="memberName" tick={{ fontSize: 12 }} />
                    <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 12 }} />
                    <Tooltip formatter={(value) => `${value}%`} />
                    <Legend />
                    <Bar
                      dataKey="completionRate"
                      name="Completion %"
                      fill="#2563eb"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="punctualityRate"
                      name="Punctuality %"
                      fill="#16a34a"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        {/* 3. Trend Line: Weekly or Monthly Punctuality */}
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>
              Punctuality Trend ({granularity === "weekly" ? "Weekly" : "Monthly"})
            </CardTitle>
            <CardDescription>
              Punctuality % over time by due date (pending-only periods
              excluded).
            </CardDescription>
          </CardHeader>
          <CardContent>
            {punctualityTrend.length === 0 ? (
              <ChartEmptyState message="No finished assignments in the selected filters." />
            ) : !mounted ? (
              <ChartLoadingState />
            ) : (
              <div className="h-[280px] w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={punctualityTrend}
                    margin={{ top: 10, right: 16, left: 0, bottom: 8 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                    <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 12 }} />
                    <Tooltip formatter={(value) => `${value}%`} />
                    <Legend />
                    <Line
                      type="monotone"
                      dataKey="punctualityRate"
                      name="Punctuality %"
                      stroke="#16a34a"
                      strokeWidth={2}
                      dot={{ r: 4 }}
                      activeDot={{ r: 6 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="completionRate"
                      name="Completion %"
                      stroke="#2563eb"
                      strokeWidth={2}
                      dot={{ r: 3 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        {/* 4. Trend Bar: Penalty Total per Week or Month (Waived Excluded) */}
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>
              Penalty Trend ({granularity === "weekly" ? "Weekly" : "Monthly"})
            </CardTitle>
            <CardDescription>
              Total {penaltyUnit} per{" "}
              {granularity === "weekly" ? "week" : "month"} (waived penalties
              excluded).
            </CardDescription>
          </CardHeader>
          <CardContent>
            {penaltyTrend.length === 0 ? (
              <ChartEmptyState message="No non-waived penalties match the selected filters." />
            ) : !mounted ? (
              <ChartLoadingState />
            ) : (
              <div className="h-[280px] w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={penaltyTrend}
                    margin={{ top: 10, right: 16, left: 0, bottom: 8 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip
                      formatter={(value) => [
                        `${value} ${penaltyUnit}`,
                        "Penalty Total",
                      ]}
                    />
                    <Legend />
                    <Bar
                      dataKey="totalAmount"
                      name={`Penalty Total (${penaltyUnit})`}
                      fill="#dc2626"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
