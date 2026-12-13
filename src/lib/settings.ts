import { PenaltyUnit, type SystemSettings } from "@prisma/client";
import { prisma } from "@/lib/prisma";

/**
 * Fetches the single global SystemSettings row, creating defaults if missing.
 */
export async function getSystemSettings(): Promise<SystemSettings> {
  const existing = await prisma.systemSettings.findUnique({
    where: { id: "default" },
  });

  if (existing) {
    return existing;
  }

  return prisma.systemSettings.upsert({
    where: { id: "default" },
    update: {},
    create: {
      id: "default",
      defaultLatePenalty: 100,
      defaultMissedPenalty: 300,
      defaultGraceMinutes: 15,
      lateWindowHours: 24,
      penaltyUnit: PenaltyUnit.Points,
      autoPenaltyEnabled: true,
    },
  });
}
