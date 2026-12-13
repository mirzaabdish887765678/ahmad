import { AssignmentStatus, PenaltyStatus } from "@prisma/client";
import { computePerformanceMetrics } from "@/lib/analytics";

export type TrendGranularity = "weekly" | "monthly";

export type ReportAssignmentRow = {
  id: string;
  userId: string;
  userName: string;
  category: string;
  status: AssignmentStatus;
  isOverdue: boolean;
  dueDateKey: string; // YYYY-MM-DD in Asia/Karachi (effectiveDeadline)
};

export type ReportPenaltyRow = {
  id: string;
  userId: string;
  category: string | null;
  amount: number;
  status: PenaltyStatus;
  filterDateKey: string; // assignment effectiveDeadline date key, or createdDateKey for manual penalties
  createdDateKey: string; // YYYY-MM-DD in Asia/Karachi
};

export type ReportFilters = {
  fromDate: string;
  toDate: string;
  memberId: string;
  category: string;
  granularity: TrendGranularity;
};

export type StatusBreakdownDatum = {
  name: string;
  status: AssignmentStatus;
  value: number;
  color: string;
};

export type MemberComparisonDatum = {
  userId: string;
  memberName: string;
  completionRate: number;
  punctualityRate: number;
  onTime: number;
  late: number;
  missed: number;
  pending: number;
  finishedCount: number;
};

export type PunctualityTrendDatum = {
  bucketKey: string;
  label: string;
  punctualityRate: number;
  completionRate: number;
  onTime: number;
  late: number;
  missed: number;
  finishedCount: number;
};

export type PenaltyTrendDatum = {
  bucketKey: string;
  label: string;
  totalAmount: number;
  count: number;
};

const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

function parseDateKeyParts(dateKey: string): {
  year: number;
  month: number;
  day: number;
} | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) return null;
  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
  };
}

/**
 * Maps a `YYYY-MM-DD` (Asia/Karachi) date key to its weekly (Monday-start
 * `YYYY-MM-DD`) or monthly (`YYYY-MM`) bucket key.
 */
export function getBucketKey(
  dateKey: string,
  granularity: TrendGranularity
): string {
  if (granularity === "monthly") {
    return dateKey.slice(0, 7);
  }

  const parts = parseDateKeyParts(dateKey);
  if (!parts) {
    return dateKey;
  }

  const utcDate = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
  const dayOfWeek = utcDate.getUTCDay(); // 0 = Sun, 1 = Mon, ...
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  utcDate.setUTCDate(utcDate.getUTCDate() + diffToMonday);

  const y = utcDate.getUTCFullYear();
  const m = String(utcDate.getUTCMonth() + 1).padStart(2, "0");
  const d = String(utcDate.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Formats a weekly (`YYYY-MM-DD`) or monthly (`YYYY-MM`) bucket key for chart axes.
 */
export function formatBucketLabel(
  bucketKey: string,
  granularity: TrendGranularity
): string {
  if (granularity === "monthly") {
    const match = /^(\d{4})-(\d{2})$/.exec(bucketKey);
    if (!match) return bucketKey;
    const monthName = SHORT_MONTHS[Number(match[2]) - 1] ?? match[2];
    return `${monthName} ${match[1]}`;
  }

  const parts = parseDateKeyParts(bucketKey);
  if (!parts) return bucketKey;
  const monthName = SHORT_MONTHS[parts.month - 1] ?? String(parts.month);
  return `Wk ${monthName} ${String(parts.day).padStart(2, "0")}`;
}

export function filterReportAssignments(
  rows: ReportAssignmentRow[],
  filters: Pick<ReportFilters, "fromDate" | "toDate" | "memberId" | "category">
): ReportAssignmentRow[] {
  return rows.filter((row) => {
    if (filters.memberId !== "ALL" && row.userId !== filters.memberId) {
      return false;
    }
    if (filters.category !== "ALL" && row.category !== filters.category) {
      return false;
    }
    if (filters.fromDate && row.dueDateKey < filters.fromDate) {
      return false;
    }
    if (filters.toDate && row.dueDateKey > filters.toDate) {
      return false;
    }
    return true;
  });
}

export function filterReportPenalties(
  rows: ReportPenaltyRow[],
  filters: Pick<ReportFilters, "fromDate" | "toDate" | "memberId" | "category">
): ReportPenaltyRow[] {
  return rows.filter((row) => {
    if (filters.memberId !== "ALL" && row.userId !== filters.memberId) {
      return false;
    }
    if (filters.category !== "ALL" && row.category !== filters.category) {
      return false;
    }
    if (filters.fromDate && row.filterDateKey < filters.fromDate) {
      return false;
    }
    if (filters.toDate && row.filterDateKey > filters.toDate) {
      return false;
    }
    return true;
  });
}

/**
 * Builds the Donut chart dataset: share of On Time, Late, Missed, and Pending.
 */
export function buildStatusBreakdownData(
  assignments: ReportAssignmentRow[]
): StatusBreakdownDatum[] {
  const metrics = computePerformanceMetrics(assignments);
  return [
    {
      name: "On Time",
      status: AssignmentStatus.ON_TIME,
      value: metrics.onTime,
      color: "#16a34a",
    },
    {
      name: "Late",
      status: AssignmentStatus.LATE,
      value: metrics.late,
      color: "#d97706",
    },
    {
      name: "Missed",
      status: AssignmentStatus.MISSED,
      value: metrics.missed,
      color: "#dc2626",
    },
    {
      name: "Pending",
      status: AssignmentStatus.PENDING,
      value: metrics.pending,
      color: "#64748b",
    },
  ];
}

/**
 * Builds the Bar chart dataset: Completion rate and Punctuality per member.
 */
export function buildMemberComparisonData(
  assignments: ReportAssignmentRow[]
): MemberComparisonDatum[] {
  const byUser = new Map<
    string,
    { userName: string; items: ReportAssignmentRow[] }
  >();

  for (const row of assignments) {
    const existing = byUser.get(row.userId);
    if (existing) {
      existing.items.push(row);
    } else {
      byUser.set(row.userId, { userName: row.userName, items: [row] });
    }
  }

  return Array.from(byUser.entries())
    .map(([userId, group]) => {
      const metrics = computePerformanceMetrics(group.items);
      return {
        userId,
        memberName: group.userName,
        completionRate: metrics.completionRate ?? 0,
        punctualityRate: metrics.punctualityRate ?? 0,
        onTime: metrics.onTime,
        late: metrics.late,
        missed: metrics.missed,
        pending: metrics.pending,
        finishedCount: metrics.finishedCount,
      };
    })
    .sort((a, b) => a.memberName.localeCompare(b.memberName));
}

/**
 * Builds the Trend line dataset: weekly or monthly punctuality (and completion).
 * Buckets with only PENDING tasks (`finishedCount === 0`) are excluded because
 * pending tasks are excluded from punctuality per PDF Section 4.10.
 */
export function buildPunctualityTrendData(
  assignments: ReportAssignmentRow[],
  granularity: TrendGranularity
): PunctualityTrendDatum[] {
  const byBucket = new Map<string, ReportAssignmentRow[]>();

  for (const row of assignments) {
    const bucketKey = getBucketKey(row.dueDateKey, granularity);
    const list = byBucket.get(bucketKey);
    if (list) {
      list.push(row);
    } else {
      byBucket.set(bucketKey, [row]);
    }
  }

  return Array.from(byBucket.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([bucketKey, items]) => {
      const metrics = computePerformanceMetrics(items);
      return {
        bucketKey,
        label: formatBucketLabel(bucketKey, granularity),
        punctualityRate: metrics.punctualityRate ?? 0,
        completionRate: metrics.completionRate ?? 0,
        onTime: metrics.onTime,
        late: metrics.late,
        missed: metrics.missed,
        finishedCount: metrics.finishedCount,
      };
    })
    .filter((point) => point.finishedCount > 0);
}

/**
 * Builds the Penalty trend bar dataset: penalty total per week or month,
 * excluding WAIVED penalties per PDF Section 4.10.
 */
export function buildPenaltyTrendData(
  penalties: ReportPenaltyRow[],
  granularity: TrendGranularity
): PenaltyTrendDatum[] {
  const byBucket = new Map<string, { totalAmount: number; count: number }>();

  for (const row of penalties) {
    if (row.status === PenaltyStatus.WAIVED) {
      continue;
    }
    const bucketKey = getBucketKey(row.createdDateKey, granularity);
    const existing = byBucket.get(bucketKey);
    if (existing) {
      existing.totalAmount += row.amount;
      existing.count += 1;
    } else {
      byBucket.set(bucketKey, { totalAmount: row.amount, count: 1 });
    }
  }

  return Array.from(byBucket.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([bucketKey, agg]) => ({
      bucketKey,
      label: formatBucketLabel(bucketKey, granularity),
      totalAmount: agg.totalAmount,
      count: agg.count,
    }));
}
