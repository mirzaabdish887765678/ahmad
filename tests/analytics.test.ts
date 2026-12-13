import assert from "node:assert/strict";
import test from "node:test";
import { AssignmentStatus } from "@prisma/client";
import { computePerformanceMetrics, formatPercent } from "../src/lib/analytics";

test("computePerformanceMetrics excludes PENDING from completion and punctuality rates", () => {
  const result = computePerformanceMetrics([
    { status: AssignmentStatus.ON_TIME, isOverdue: false },
    { status: AssignmentStatus.ON_TIME, isOverdue: false },
    { status: AssignmentStatus.LATE, isOverdue: false },
    { status: AssignmentStatus.MISSED, isOverdue: false },
    { status: AssignmentStatus.PENDING, isOverdue: true },
    { status: AssignmentStatus.PENDING, isOverdue: false },
  ]);

  assert.equal(result.total, 6);
  assert.equal(result.pending, 2);
  assert.equal(result.overdue, 1);
  assert.equal(result.onTime, 2);
  assert.equal(result.late, 1);
  assert.equal(result.missed, 1);
  assert.equal(result.finishedCount, 4);
  assert.equal(result.completionRate, 75);
  assert.equal(result.punctualityRate, 50);
});

test("computePerformanceMetrics returns null rates when only PENDING or empty", () => {
  const empty = computePerformanceMetrics([]);
  assert.equal(empty.total, 0);
  assert.equal(empty.finishedCount, 0);
  assert.equal(empty.completionRate, null);
  assert.equal(empty.punctualityRate, null);
  assert.equal(formatPercent(empty.completionRate), "—");

  const pendingOnly = computePerformanceMetrics([
    { status: AssignmentStatus.PENDING, isOverdue: true },
  ]);
  assert.equal(pendingOnly.pending, 1);
  assert.equal(pendingOnly.overdue, 1);
  assert.equal(pendingOnly.completionRate, null);
  assert.equal(pendingOnly.punctualityRate, null);
});

test("computePerformanceMetrics rounds rates to 1 decimal place", () => {
  const result = computePerformanceMetrics([
    { status: AssignmentStatus.ON_TIME, isOverdue: false },
    { status: AssignmentStatus.LATE, isOverdue: false },
    { status: AssignmentStatus.MISSED, isOverdue: false },
  ]);

  assert.equal(result.completionRate, 66.7);
  assert.equal(result.punctualityRate, 33.3);
  assert.equal(formatPercent(result.completionRate), "66.7%");
  assert.equal(formatPercent(100), "100%");
});
