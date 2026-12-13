import { requireAdminPage } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { getSystemSettings } from "@/lib/settings";
import { SettingsManager } from "@/components/settings-manager";

export default async function AdminSettingsPage() {
  const admin = await requireAdminPage();
  if (!admin) {
    return null;
  }

  const [settings, rules] = await Promise.all([
    getSystemSettings(),
    prisma.penaltyRule.findMany({
      orderBy: [{ minHoursLate: "asc" }, { maxHoursLate: "asc" }],
    }),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">System Settings</h1>
        <p className="text-sm text-muted-foreground">
          Configure global grace minutes, late window, default penalties, unit
          label, automatic penalty switch, and non-overlapping late penalty
          tiers.
        </p>
      </div>

      <SettingsManager
        settings={{
          defaultLatePenalty: settings.defaultLatePenalty,
          defaultMissedPenalty: settings.defaultMissedPenalty,
          defaultGraceMinutes: settings.defaultGraceMinutes,
          lateWindowHours: settings.lateWindowHours,
          penaltyUnit: settings.penaltyUnit,
          autoPenaltyEnabled: settings.autoPenaltyEnabled,
        }}
        rules={rules.map((r) => ({
          id: r.id,
          minHoursLate: r.minHoursLate,
          maxHoursLate: r.maxHoursLate,
          amount: r.amount,
          isActive: r.isActive,
        }))}
      />
    </div>
  );
}
