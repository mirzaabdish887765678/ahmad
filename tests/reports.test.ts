import assert from "node:assert/strict";
import test from "node:test";
import { AssignmentStatus, PenaltyStatus } from "@prisma/client";
import {
  buildMemberComparisonData,
  buildPenaltyTrendData,
  buildPunctualityTrendData,
  buildStatusBreakdownData,
  filterReportAssignments,
  filterReportPenalties,
  formatBucketLabel,
  getBucketKey,
  type ReportAssignmentRow,
  type ReportPenaltyRow,
} from "../src/lib/reports";

const sampleAssignments: ReportAssignmentRow[] = [
  {
    id: "a1",
    userId: "u1",
    userName: "Ayesha",
    category: "Backend",
    status: AssignmentStatus.ON_TIME,
    isOverdue: false,
    dueDateKey: "2026-12-01", // Tue -> Week of 2026-11-30
  },
  {
    id: "a2",
    userId: "u1",
    userName: "Ayesha",
    category: "Backend",
    status: AssignmentStatus.LATE,
    isOverdue: false,
    dueDateKey: "2026-12-03", // Thu -> Week of 2026-11-30
  },
  {
    id: "a3",
    userId: "u2",
    userName: "Bilal",
    category: "Design",
    status: AssignmentStatus.MISSED,
    isOverdue: false,
    dueDateKey: "2026-12-08", // Tue -> Week of 2026-12-07
  },
  {
    id: "a4",
    userId: "u2",
    userName: "Bilal",
    category: "Design",
    status: AssignmentStatus.PENDING,
    isOverdue: false,
    dueDateKey: "2026-12-15", // Tue -> Week of 2026-12-14 (pending only)
  },
];

const samplePenalties: ReportPenaltyRow[] = [
  {
    id: "p1",
    userId: "u1",
    category: "Backend",
    amount: 100,
    status: PenaltyStatus.UNPAID,
    filterDateKey: "2026-12-03",
    createdDateKey: "2026-12-03",
  },
  {
    id: "p2",
    userId: "u2",
    category: "Design",
    amount: 300,
    status: PenaltyStatus.PAID,
    filterDateKey: "2026-12-08",
    createdDateKey: "2026-12-09",
  },
  {
    id: "p3",
    userId: "u2",
    category: "Design",
    amount: 999,
    status: PenaltyStatus.WAIVED,
    filterDateKey: "2026-12-08",
    createdDateKey: "2026-12-09",
  },
  {
    id: "p4",
    userId: "u1",
    category: null,
    amount: -25,
    status: PenaltyStatus.PAID,
    filterDateKey: "2026-12-10",
    createdDateKey: "2026-12-10",
  },
];

test("getBucketKey and formatBucketLabel compute weekly Monday and monthly buckets", () => {
  assert.equal(getBucketKey("2026-12-01", "weekly"), "2026-11-30");
  assert.equal(getBucketKey("2026-12-13", "weekly"), "2026-12-07"); // Sunday -> previous Monday
  assert.equal(getBucketKey("2026-12-13", "monthly"), "2026-12");

  assert.equal(formatBucketLabel("2026-11-30", "weekly"), "Wk Nov 30");
  assert.equal(formatBucketLabel("2026-12", "monthly"), "Dec 2026");
});

test("filterReportAssignments filters by date range, member, and category", () => {
  const byCategory = filterReportAssignments(sampleAssignments, {
    fromDate: "",
    toDate: "",
    memberId: "ALL",
    category: "Backend",
  });
  assert.deepEqual(
    byCategory.map((a) => a.id),
    ["a1", "a2"]
  );

  const byDateAndMember = filterReportAssignments(sampleAssignments, {
    fromDate: "2026-12-02",
    toDate: "2026-12-10",
    memberId: "u2",
    category: "ALL",
  });
  assert.deepEqual(
    byDateAndMember.map((a) => a.id),
    ["a3"]
  );
});

test("buildStatusBreakdownData and buildMemberComparisonData match manual counts", () => {
  const breakdown = buildStatusBreakdownData(sampleAssignments);
  assert.deepEqual(
    breakdown.map((d) => [d.name, d.value]),
    [
      ["On Time", 1],
      ["Late", 1],
      ["Missed", 1],
      ["Pending", 1],
    ]
  );

  const members = buildMemberComparisonData(sampleAssignments);
  assert.equal(members.length, 2);
  // Ayesha: 1 ON_TIME, 1 LATE => completion 100%, punctuality 50%
  assert.equal(members[0].memberName, "Ayesha");
  assert.equal(members[0].completionRate, 100);
  assert.equal(members[0].punctualityRate, 50);
  // Bilal: 1 MISSED, 1 PENDING => completion 0%, punctuality 0%
  assert.equal(members[1].memberName, "Bilal");
  assert.equal(members[1].completionRate, 0);
  assert.equal(members[1].punctualityRate, 0);
  assert.equal(members[1].pending, 1);
});

test("buildPunctualityTrendData excludes pending-only buckets", () => {
  const weekly = buildPunctualityTrendData(sampleAssignments, "weekly");
  assert.equal(weekly.length, 2);
  assert.equal(weekly[0].bucketKey, "2026-11-30");
  assert.equal(weekly[0].punctualityRate, 50);
  assert.equal(weekly[1].bucketKey, "2026-12-07");
  assert.equal(weekly[1].punctualityRate, 0);

  const monthly = buildPunctualityTrendData(sampleAssignments, "monthly");
  assert.equal(monthly.length, 1);
  assert.equal(monthly[0].bucketKey, "2026-12");
  assert.equal(monthly[0].punctualityRate, 33.3);
  assert.equal(monthly[0].completionRate, 66.7);
});

test("buildPenaltyTrendData excludes WAIVED penalties and respects filters", () => {
  const weeklyAll = buildPenaltyTrendData(samplePenalties, "weekly");
  assert.deepEqual(
    weeklyAll.map((b) => [b.bucketKey, b.totalAmount, b.count]),
    [
      ["2026-11-30", 100, 1],
      ["2026-12-07", 275, 2], // 300 + (-25); 999 WAIVED excluded!
    ]
  );

  const designPenalties = filterReportPenalties(samplePenalties, {
    fromDate: "",
    toDate: "",
    memberId: "ALL",
    category: "Design",
  });
  const monthlyDesign = buildPenaltyTrendData(designPenalties, "monthly");
  assert.deepEqual(
    monthlyDesign.map((b) => [b.bucketKey, b.totalAmount, b.count]),
    [["2026-12", 300, 1]]
  );
});
