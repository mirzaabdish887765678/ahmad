import { Role } from "@prisma/client";
import { requirePageSession } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { getSystemSettings } from "@/lib/settings";
import { formatKarachiDateKey, formatKarachiDateTime } from "@/lib/time";
import {
  PenaltyLedger,
  type PenaltyLedgerItem,
} from "@/components/penalty-ledger";

export default async function MemberPenaltiesPage() {
  const user = await requirePageSession();
  if (user.role !== Role.MEMBER) {
    return null;
  }

  const [settings, rawPenalties] = await Promise.all([
    getSystemSettings(),
    prisma.penalty.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      include: {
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
    userId: user.id,
    userName: user.name,
    userEmail: user.email,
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
        <h1 className="text-2xl font-bold tracking-tight">My Penalties</h1>
        <p className="text-sm text-muted-foreground">
          View your own penalty records, totals, and settlement statuses.
        </p>
      </div>

      <PenaltyLedger
        mode="member"
        penalties={penalties}
        penaltyUnit={settings.penaltyUnit}
      />
    </div>
  );
}
