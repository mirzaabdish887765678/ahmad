import assert from "node:assert/strict";
import test from "node:test";
import { resolveAutomaticPenaltyAmount } from "../src/lib/penalty-engine";
import type { TierInterval } from "../src/lib/penalty-rules";

const rules: TierInterval[] = [
  { id: "r1", minHoursLate: 0, maxHoursLate: 6, amount: 50, isActive: true },
  { id: "r2", minHoursLate: 6, maxHoursLate: 24, amount: 100, isActive: true },
  { id: "r3", minHoursLate: 0, maxHoursLate: 12, amount: 999, isActive: false },
];

const settingsOn = {
  defaultLatePenalty: 120,
  defaultMissedPenalty: 300,
  autoPenaltyEnabled: true,
};

test("LATE priority: task custom > matching tier > default", () => {
  // 1. Task custom wins even if tier also matches
  const custom = resolveAutomaticPenaltyAmount({
    type: "LATE",
    hoursLate: 2,
    taskCustomLatePenalty: 75,
    taskCustomMissedPenalty: null,
    settings: settingsOn,
    rules,
  });
  assert.equal(custom.shouldCreate, true);
  assert.equal(custom.amount, 75);
  assert.equal(custom.source, "TASK_CUSTOM");

  // 2. Custom 0 means no penalty created
  const customZero = resolveAutomaticPenaltyAmount({
    type: "LATE",
    hoursLate: 2,
    taskCustomLatePenalty: 0,
    taskCustomMissedPenalty: null,
    settings: settingsOn,
    rules,
  });
  assert.equal(customZero.shouldCreate, false);
  assert.equal(customZero.amount, 0);
  assert.equal(customZero.source, "TASK_CUSTOM");

  // 3. Matching tier wins when task custom is null
  const tier1 = resolveAutomaticPenaltyAmount({
    type: "LATE",
    hoursLate: 6,
    taskCustomLatePenalty: null,
    taskCustomMissedPenalty: null,
    settings: settingsOn,
    rules,
  });
  assert.equal(tier1.amount, 50);
  assert.equal(tier1.source, "TIER_RULE");

  const tier2 = resolveAutomaticPenaltyAmount({
    type: "LATE",
    hoursLate: 6.5,
    taskCustomLatePenalty: null,
    taskCustomMissedPenalty: null,
    settings: settingsOn,
    rules,
  });
  assert.equal(tier2.amount, 100);
  assert.equal(tier2.source, "TIER_RULE");

  // 4. Falls back to default when no tier matches
  const fallback = resolveAutomaticPenaltyAmount({
    type: "LATE",
    hoursLate: 30,
    taskCustomLatePenalty: null,
    taskCustomMissedPenalty: null,
    settings: settingsOn,
    rules,
  });
  assert.equal(fallback.amount, 120);
  assert.equal(fallback.source, "DEFAULT");
});

test("MISSED priority: task custom > default", () => {
  const custom = resolveAutomaticPenaltyAmount({
    type: "MISSED",
    hoursLate: 25,
    taskCustomLatePenalty: 50,
    taskCustomMissedPenalty: 450,
    settings: settingsOn,
    rules,
  });
  assert.equal(custom.amount, 450);
  assert.equal(custom.source, "TASK_CUSTOM");

  const fallback = resolveAutomaticPenaltyAmount({
    type: "MISSED",
    hoursLate: 25,
    taskCustomLatePenalty: 50,
    taskCustomMissedPenalty: null,
    settings: settingsOn,
    rules,
  });
  assert.equal(fallback.amount, 300);
  assert.equal(fallback.source, "DEFAULT");
});

test("Auto penalty disabled creates no penalty", () => {
  const disabledLate = resolveAutomaticPenaltyAmount({
    type: "LATE",
    hoursLate: 3,
    taskCustomLatePenalty: 50,
    taskCustomMissedPenalty: 200,
    settings: { ...settingsOn, autoPenaltyEnabled: false },
    rules,
  });
  assert.equal(disabledLate.shouldCreate, false);
  assert.equal(disabledLate.source, "DISABLED");

  const disabledMissed = resolveAutomaticPenaltyAmount({
    type: "MISSED",
    hoursLate: 30,
    taskCustomLatePenalty: null,
    taskCustomMissedPenalty: 200,
    settings: { ...settingsOn, autoPenaltyEnabled: false },
    rules,
  });
  assert.equal(disabledMissed.shouldCreate, false);
  assert.equal(disabledMissed.source, "DISABLED");
});
