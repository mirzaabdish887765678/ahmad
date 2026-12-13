import { requireAdminPage } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { getSystemSettings } from "@/lib/settings";
import { formatKarachiDateKey, formatKarachiDateTime } from "@/lib/time";
import {
  PenaltyLedger,
  type PenaltyLedgerItem,
} from "@/components/penalty-ledger";

export default async function AdminPenaltiesPage() {
  const admin = await requireAdminPage();
  if (!admin) {
    return null;
  }

  const [settings, members, rawPenalties] = await Promise.all([
    getSystemSettings(),
    prisma.user.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true, email: true },
    }),
    prisma.penalty.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        user: { select: { id: true, name: true, email: true } },
        assignment: {
          select: {
            task: { select: { title: true } },
          },
        },
      },
    }),
  ]);

  const penalties: PenaltyLedgerItem[] = rawPenalties.map((p) => ({
    id: p.id,
    userId: p.user.id,
    userName: p.user.name,
    userEmail: p.user.email,
    taskTitle: p.assignment?.task.title ?? null,
    type: p.type,
    amount: p.amount,
    reason: p.reason,
    status: p.status,
    waiveReason: p.waiveReason,
    createdAtLabel: formatKarachiDateTime(p.createdAt),
    createdDateKey: formatKarachiDateKey(p.createdAt),
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Penalty Ledger</h1>
        <p className="text-sm text-muted-foreground">
          Review all member penalties, filter by member, status, or date, and
          mark penalties Paid or Waived with a written reason.
        </p>
      </div>

      <PenaltyLedger
        mode="admin"
        penalties={penalties}
        members={members}
        penaltyUnit={settings.penaltyUnit}
      />
    </div>
  );
}
