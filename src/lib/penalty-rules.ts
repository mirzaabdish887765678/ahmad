export type TierInterval = {
  id?: string;
  minHoursLate: number;
  maxHoursLate: number;
  amount: number;
  isActive: boolean;
};

/**
 * Checks whether a half-open tier interval `(minHoursLate, maxHoursLate]`
 * overlaps any active tier in `existingRules` (excluding `candidate.id`).
 *
 * Adjacent tiers sharing a boundary (e.g. (0, 6] and (6, 24]) do NOT overlap.
 */
export function findOverlappingTier<T extends TierInterval>(
  candidate: TierInterval,
  existingRules: T[]
): T | null {
  if (!candidate.isActive) {
    return null;
  }

  for (const rule of existingRules) {
    if (!rule.isActive) continue;
    if (candidate.id && rule.id === candidate.id) continue;

    if (
      candidate.minHoursLate < rule.maxHoursLate &&
      rule.minHoursLate < candidate.maxHoursLate
    ) {
      return rule;
    }
  }

  return null;
}

/**
 * Finds the matching active late-penalty tier for `hoursLate > 0` using
 * half-open `(minHoursLate, maxHoursLate]` matching.
 */
export function findMatchingLateTier<T extends TierInterval>(
  hoursLate: number,
  rules: T[]
): T | null {
  if (hoursLate <= 0) {
    return null;
  }

  const ordered = [...rules]
    .filter((r) => r.isActive)
    .sort((a, b) => a.minHoursLate - b.minHoursLate);

  for (const rule of ordered) {
    if (hoursLate > rule.minHoursLate && hoursLate <= rule.maxHoursLate) {
      return rule;
    }
  }

  return null;
}
