import { AssignmentStatus } from "@prisma/client";

export type AssignmentStatusSnapshot = {
  status: AssignmentStatus;
  isOverdue: boolean;
};

export type PerformanceMetrics = {
  total: number;
  pending: number;
  overdue: number;
  onTime: number;
  late: number;
  missed: number;
  finishedCount: number;
  completionRate: number | null;
  punctualityRate: number | null;
};

function roundOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

/**
 * Computes assignment status counts, overdue count, completion rate, and
 * punctuality rate per PDF Section 4.10:
 * - Completion rate = (On Time + Late) / (On Time + Late + Missed)
 * - Punctuality = On Time / (On Time + Late + Missed)
 * - Pending assignments are excluded from both rate denominators.
 */
export function computePerformanceMetrics(
  items: AssignmentStatusSnapshot[]
): PerformanceMetrics {
  let pending = 0;
  let overdue = 0;
  let onTime = 0;
  let late = 0;
  let missed = 0;

  for (const item of items) {
    switch (item.status) {
      case AssignmentStatus.PENDING:
        pending += 1;
        if (item.isOverdue) {
          overdue += 1;
        }
        break;
      case AssignmentStatus.ON_TIME:
        onTime += 1;
        break;
      case AssignmentStatus.LATE:
        late += 1;
        break;
      case AssignmentStatus.MISSED:
        missed += 1;
        break;
    }
  }

  const finishedCount = onTime + late + missed;
  const completionRate =
    finishedCount > 0
      ? roundOneDecimal(((onTime + late) / finishedCount) * 100)
      : null;
  const punctualityRate =
    finishedCount > 0 ? roundOneDecimal((onTime / finishedCount) * 100) : null;

  return {
    total: items.length,
    pending,
    overdue,
    onTime,
    late,
    missed,
    finishedCount,
    completionRate,
    punctualityRate,
  };
}

/**
 * Formats a nullable percentage (e.g. `83.3` -> `"83.3%"`, `100` -> `"100%"`, `null` -> `"—"`).
 */
export function formatPercent(value: number | null): string {
  if (value === null) {
    return "—";
  }
  return Number.isInteger(value) ? `${value}%` : `${value.toFixed(1)}%`;
}
