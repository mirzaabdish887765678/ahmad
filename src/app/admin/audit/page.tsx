import { Prisma } from "@prisma/client";
import { requireAdminPage } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { formatKarachiDateKey, formatKarachiDateTime } from "@/lib/time";
import {
  AuditLogViewer,
  type AuditLogItem,
} from "@/components/audit-log-viewer";

function formatAuditJson(value: Prisma.JsonValue | null): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  return JSON.stringify(value, null, 2);
}

export default async function AdminAuditPage() {
  const admin = await requireAdminPage();
  if (!admin) {
    return null;
  }

  const rawLogs = await prisma.auditLog.findMany({
    orderBy: { createdAt: "desc" },
    take: 500,
    include: {
      actor: {
        select: {
          id: true,
          name: true,
          email: true,
        },
      },
    },
  });

  const logs: AuditLogItem[] = rawLogs.map((log) => ({
    id: log.id,
    actorId: log.actor.id,
    actorName: log.actor.name,
    actorEmail: log.actor.email,
    action: log.action,
    entity: log.entity,
    entityId: log.entityId,
    oldValueText: formatAuditJson(log.oldValue),
    newValueText: formatAuditJson(log.newValue),
    reason: log.reason,
    createdAtLabel: formatKarachiDateTime(log.createdAt),
    createdDateKey: formatKarachiDateKey(log.createdAt),
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Audit Log</h1>
        <p className="text-sm text-muted-foreground">
          Read-only record of all administrator changes across members, tasks,
          penalties, overrides, and system settings. Passwords and secrets are
          never logged.
        </p>
      </div>

      <AuditLogViewer logs={logs} />
    </div>
  );
}
