import assert from "node:assert/strict";
import test from "node:test";
import {
  findMatchingLateTier,
  findOverlappingTier,
  type TierInterval,
} from "../src/lib/penalty-rules";

const existingTiers: TierInterval[] = [
  { id: "t1", minHoursLate: 0, maxHoursLate: 6, amount: 50, isActive: true },
  { id: "t2", minHoursLate: 6, maxHoursLate: 24, amount: 100, isActive: true },
  {
    id: "t3",
    minHoursLate: 2,
    maxHoursLate: 10,
    amount: 75,
    isActive: false,
  },
];

test("Adjacent tiers (0, 6] and (6, 24] do not overlap", () => {
  const overlap = findOverlappingTier(
    { minHoursLate: 24, maxHoursLate: 48, amount: 150, isActive: true },
    existingTiers
  );
  assert.equal(overlap, null);
});

test("Overlapping active tier is detected", () => {
  const overlap = findOverlappingTier(
    { minHoursLate: 5, maxHoursLate: 12, amount: 80, isActive: true },
    existingTiers
  );
  assert.ok(overlap);
  assert.equal(overlap.id, "t1");
});

test("Inactive tiers do not block or trigger overlap", () => {
  const inactiveCandidate = findOverlappingTier(
    { minHoursLate: 1, maxHoursLate: 8, amount: 90, isActive: false },
    existingTiers
  );
  assert.equal(inactiveCandidate, null);

  // t3 (2, 10] is inactive so (6, 24] editing itself does not collide with t3
  const editSelf = findOverlappingTier(
    { id: "t2", minHoursLate: 6, maxHoursLate: 24, amount: 120, isActive: true },
    existingTiers
  );
  assert.equal(editSelf, null);
});

test("Late tier matching uses half-open (minHoursLate, maxHoursLate] boundaries", () => {
  assert.equal(findMatchingLateTier(0, existingTiers), null);
  assert.equal(findMatchingLateTier(0.01, existingTiers)?.amount, 50);
  assert.equal(findMatchingLateTier(6, existingTiers)?.amount, 50);
  assert.equal(findMatchingLateTier(6.001, existingTiers)?.amount, 100);
  assert.equal(findMatchingLateTier(24, existingTiers)?.amount, 100);
  assert.equal(findMatchingLateTier(24.01, existingTiers), null);
});
