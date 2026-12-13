import assert from "node:assert/strict";
import test from "node:test";
import { AssignmentStatus } from "@prisma/client";
import { calculateAssignmentStatus } from "../src/lib/task-status";
import {
  formatKarachiDateTimeInput,
  parseKarachiDateTimeInput,
} from "../src/lib/time";

// Base example from PDF Section 3.2:
// Monday Dec 14, 2026 5:00 PM PKT (+05:00) == 2026-12-14T12:00:00.000Z
const DUE_5PM_PKT = new Date("2026-12-14T17:00:00.000+05:00");
const ON_TIME_CUTOFF_515PM = new Date("2026-12-14T17:15:00.000+05:00");
const MISSED_CUTOFF_NEXT_DAY_515PM = new Date("2026-12-15T17:15:00.000+05:00");

const baseInput = {
  dueDate: DUE_5PM_PKT,
  extendedDueDate: null,
  taskGraceMinutes: null,
  defaultGraceMinutes: 15,
  lateWindowHours: 24,
  submittedAt: null,
};

test("PDF example: submit at 5:10 PM is ON_TIME", () => {
  const result = calculateAssignmentStatus({
    ...baseInput,
    submittedAt: new Date("2026-12-14T17:10:00.000+05:00"),
    now: new Date("2026-12-14T17:10:00.000+05:00"),
  });
  assert.equal(result.status, AssignmentStatus.ON_TIME);
  assert.equal(result.isOverdue, false);
  assert.equal(result.canSubmit, false);
  assert.equal(result.hoursLate, 0);
});

test("Exact on-time cutoff boundary: at 5:15:00.000 PM is ON_TIME; 1ms after is LATE", () => {
  const atExactCutoff = calculateAssignmentStatus({
    ...baseInput,
    submittedAt: new Date(ON_TIME_CUTOFF_515PM.getTime()),
    now: new Date(ON_TIME_CUTOFF_515PM.getTime()),
  });
  assert.equal(atExactCutoff.status, AssignmentStatus.ON_TIME);
  assert.equal(atExactCutoff.hoursLate, 0);

  const oneMsAfter = calculateAssignmentStatus({
    ...baseInput,
    submittedAt: new Date(ON_TIME_CUTOFF_515PM.getTime() + 1),
    now: new Date(ON_TIME_CUTOFF_515PM.getTime() + 1),
  });
  assert.equal(oneMsAfter.status, AssignmentStatus.LATE);
  assert.ok(oneMsAfter.hoursLate > 0);
});

test("PDF example: submit at 9:00 PM is LATE", () => {
  const result = calculateAssignmentStatus({
    ...baseInput,
    submittedAt: new Date("2026-12-14T21:00:00.000+05:00"),
    now: new Date("2026-12-14T21:00:00.000+05:00"),
  });
  assert.equal(result.status, AssignmentStatus.LATE);
  assert.equal(result.canSubmit, false);
});

test("Exact missed cutoff boundary for submission: at 5:15:00.000 PM next day is LATE; 1ms after is MISSED", () => {
  const atExactMissedCutoff = calculateAssignmentStatus({
    ...baseInput,
    submittedAt: new Date(MISSED_CUTOFF_NEXT_DAY_515PM.getTime()),
    now: new Date(MISSED_CUTOFF_NEXT_DAY_515PM.getTime()),
  });
  assert.equal(atExactMissedCutoff.status, AssignmentStatus.LATE);

  const oneMsAfterMissedCutoff = calculateAssignmentStatus({
    ...baseInput,
    submittedAt: new Date(MISSED_CUTOFF_NEXT_DAY_515PM.getTime() + 1),
    now: new Date(MISSED_CUTOFF_NEXT_DAY_515PM.getTime() + 1),
  });
  assert.equal(oneMsAfterMissedCutoff.status, AssignmentStatus.MISSED);
});

test("Unsubmitted PENDING, Overdue label, and exact missed cutoff transitions", () => {
  const atOnTimeCutoff = calculateAssignmentStatus({
    ...baseInput,
    now: new Date(ON_TIME_CUTOFF_515PM.getTime()),
  });
  assert.equal(atOnTimeCutoff.status, AssignmentStatus.PENDING);
  assert.equal(atOnTimeCutoff.isOverdue, false);
  assert.equal(atOnTimeCutoff.canSubmit, true);

  const oneMsPastOnTime = calculateAssignmentStatus({
    ...baseInput,
    now: new Date(ON_TIME_CUTOFF_515PM.getTime() + 1),
  });
  assert.equal(oneMsPastOnTime.status, AssignmentStatus.PENDING);
  assert.equal(oneMsPastOnTime.isOverdue, true);
  assert.equal(oneMsPastOnTime.canSubmit, true);

  const atMissedCutoff = calculateAssignmentStatus({
    ...baseInput,
    now: new Date(MISSED_CUTOFF_NEXT_DAY_515PM.getTime()),
  });
  assert.equal(atMissedCutoff.status, AssignmentStatus.PENDING);
  assert.equal(atMissedCutoff.isOverdue, true);
  assert.equal(atMissedCutoff.canSubmit, true);

  const oneMsPastMissedCutoff = calculateAssignmentStatus({
    ...baseInput,
    now: new Date(MISSED_CUTOFF_NEXT_DAY_515PM.getTime() + 1),
  });
  assert.equal(oneMsPastMissedCutoff.status, AssignmentStatus.MISSED);
  assert.equal(oneMsPastMissedCutoff.isOverdue, false);
  assert.equal(oneMsPastMissedCutoff.canSubmit, false);
});

test("Task custom graceMinutes (including 0) overrides defaultGraceMinutes", () => {
  const zeroGrace = calculateAssignmentStatus({
    ...baseInput,
    taskGraceMinutes: 0,
    submittedAt: new Date("2026-12-14T17:00:01.000+05:00"),
    now: new Date("2026-12-14T17:00:01.000+05:00"),
  });
  assert.equal(zeroGrace.graceMinutes, 0);
  assert.equal(zeroGrace.status, AssignmentStatus.LATE);
});

test("Extended due date shifts effectiveDeadline, onTimeCutoff, and missedCutoff", () => {
  const extended = new Date("2026-12-16T17:00:00.000+05:00");
  const result = calculateAssignmentStatus({
    ...baseInput,
    extendedDueDate: extended,
    now: new Date("2026-12-16T17:10:00.000+05:00"),
  });
  assert.equal(result.effectiveDeadline.getTime(), extended.getTime());
  assert.equal(result.status, AssignmentStatus.PENDING);
  assert.equal(result.isOverdue, false);
});

test("Finished stored statuses are preserved when grace or late window changes", () => {
  const finishedOnTime = calculateAssignmentStatus({
    ...baseInput,
    defaultGraceMinutes: 0,
    lateWindowHours: 1,
    submittedAt: new Date("2026-12-14T17:10:00.000+05:00"),
    storedStatus: AssignmentStatus.ON_TIME,
    now: new Date("2026-12-20T12:00:00.000+05:00"),
  });
  assert.equal(finishedOnTime.status, AssignmentStatus.ON_TIME);

  const finishedMissed = calculateAssignmentStatus({
    ...baseInput,
    lateWindowHours: 500,
    storedStatus: AssignmentStatus.MISSED,
    now: new Date("2026-12-16T12:00:00.000+05:00"),
  });
  assert.equal(finishedMissed.status, AssignmentStatus.MISSED);
  assert.equal(finishedMissed.canSubmit, false);
});

test("Asia/Karachi datetime-local parser and formatter round-trip accurately", () => {
  const parsed = parseKarachiDateTimeInput("2026-12-14T17:00");
  assert.ok(parsed);
  assert.equal(parsed.toISOString(), "2026-12-14T12:00:00.000Z");
  assert.equal(formatKarachiDateTimeInput(parsed), "2026-12-14T17:00");

  assert.equal(parseKarachiDateTimeInput("2026-02-30T17:00"), null);
  assert.equal(parseKarachiDateTimeInput("not-a-date"), null);
});
