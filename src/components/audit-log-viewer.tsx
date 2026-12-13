"use client";

import { useMemo, useState } from "react";
import { RotateCcw, Search, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export type AuditLogItem = {
  id: string;
  actorId: string;
  actorName: string;
  actorEmail: string;
  action: string;
  entity: string;
  entityId: string;
  oldValueText: string | null;
  newValueText: string | null;
  reason: string | null;
  createdAtLabel: string;
  createdDateKey: string;
};

type AuditLogViewerProps = {
  logs: AuditLogItem[];
};

const SELECT_CLASSNAME =
  "flex h-9 w-full min-w-0 rounded-lg border border-input bg-transparent px-3 py-1 text-base shadow-xs transition-[color,box-shadow] outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 md:text-sm dark:bg-input/30";

const PAGE_SIZE = 50;

export function AuditLogViewer({ logs }: AuditLogViewerProps) {
  const [query, setQuery] = useState("");
  const [actorFilter, setActorFilter] = useState("ALL");
  const [entityFilter, setEntityFilter] = useState("ALL");
  const [actionFilter, setActionFilter] = useState("ALL");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);

  const actors = useMemo(() => {
    const map = new Map<string, { id: string; name: string; email: string }>();
    for (const log of logs) {
      if (!map.has(log.actorId)) {
        map.set(log.actorId, {
          id: log.actorId,
          name: log.actorName,
          email: log.actorEmail,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      a.name.localeCompare(b.name)
    );
  }, [logs]);

  const entities = useMemo(
    () => Array.from(new Set(logs.map((l) => l.entity))).sort(),
    [logs]
  );

  const actions = useMemo(
    () => Array.from(new Set(logs.map((l) => l.action))).sort(),
    [logs]
  );

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return logs.filter((log) => {
      if (actorFilter !== "ALL" && log.actorId !== actorFilter) return false;
      if (entityFilter !== "ALL" && log.entity !== entityFilter) return false;
      if (actionFilter !== "ALL" && log.action !== actionFilter) return false;
      if (fromDate && log.createdDateKey < fromDate) return false;
      if (toDate && log.createdDateKey > toDate) return false;
      if (!normalized) return true;
      return (
        log.action.toLowerCase().includes(normalized) ||
        log.entity.toLowerCase().includes(normalized) ||
        log.entityId.toLowerCase().includes(normalized) ||
        log.actorName.toLowerCase().includes(normalized) ||
        log.actorEmail.toLowerCase().includes(normalized) ||
        (log.reason?.toLowerCase().includes(normalized) ?? false) ||
        (log.oldValueText?.toLowerCase().includes(normalized) ?? false) ||
        (log.newValueText?.toLowerCase().includes(normalized) ?? false)
      );
    });
  }, [
    logs,
    query,
    actorFilter,
    entityFilter,
    actionFilter,
    fromDate,
    toDate,
  ]);

  const visibleLogs = useMemo(
    () => filtered.slice(0, visibleLimit),
    [filtered, visibleLimit]
  );

  const hasFilters =
    query !== "" ||
    actorFilter !== "ALL" ||
    entityFilter !== "ALL" ||
    actionFilter !== "ALL" ||
    fromDate !== "" ||
    toDate !== "";

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base">Filter Audit Trail</CardTitle>
              <CardDescription>
                Showing {filtered.length} of {logs.length} recorded admin
                actions (read-only).
              </CardDescription>
            </div>
            {hasFilters && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setQuery("");
                  setActorFilter("ALL");
                  setEntityFilter("ALL");
                  setActionFilter("ALL");
                  setFromDate("");
                  setToDate("");
                  setVisibleLimit(PAGE_SIZE);
                }}
              >
                <RotateCcw className="size-3.5" />
                Reset Filters
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by action, entity ID, admin, reason, or values..."
              className="pl-9"
              aria-label="Search audit log"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="space-y-1.5">
              <Label htmlFor="audit-actor">Admin</Label>
              <select
                id="audit-actor"
                value={actorFilter}
                onChange={(e) => setActorFilter(e.target.value)}
                className={SELECT_CLASSNAME}
              >
                <option value="ALL">All Admins</option>
                {actors.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="audit-entity">Entity</Label>
              <select
                id="audit-entity"
                value={entityFilter}
                onChange={(e) => setEntityFilter(e.target.value)}
                className={SELECT_CLASSNAME}
              >
                <option value="ALL">All Entities</option>
                {entities.map((entity) => (
                  <option key={entity} value={entity}>
                    {entity}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="audit-action">Action</Label>
              <select
                id="audit-action"
                value={actionFilter}
                onChange={(e) => setActionFilter(e.target.value)}
                className={SELECT_CLASSNAME}
              >
                <option value="ALL">All Actions</option>
                {actions.map((action) => (
                  <option key={action} value={action}>
                    {action}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="audit-from">From (Asia/Karachi)</Label>
              <Input
                id="audit-from"
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="audit-to">To (Asia/Karachi)</Label>
              <Input
                id="audit-to"
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {visibleLogs.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            {logs.length === 0
              ? "No admin audit log entries recorded yet."
              : "No audit log entries match your current filters."}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {visibleLogs.map((log) => (
            <Card key={log.id}>
              <CardContent className="space-y-3 pt-5">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="default">{log.action}</Badge>
                    <Badge variant="outline">{log.entity}</Badge>
                    <span className="font-mono text-xs text-muted-foreground">
                      {log.entityId}
                    </span>
                  </div>

                  <span className="text-xs text-muted-foreground">
                    {log.createdAtLabel} (Asia/Karachi)
                  </span>
                </div>

                <div className="flex items-center gap-1.5 text-sm">
                  <ShieldCheck className="size-4 text-muted-foreground" />
                  <span className="font-medium">{log.actorName}</span>
                  <span className="text-muted-foreground">
                    ({log.actorEmail})
                  </span>
                </div>

                {log.reason && (
                  <p className="text-sm">
                    <span className="font-medium">Reason:</span> {log.reason}
                  </p>
                )}

                {(log.oldValueText || log.newValueText) && (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {log.oldValueText && (
                      <div className="space-y-1">
                        <p className="text-xs font-medium text-muted-foreground">
                          Old Value
                        </p>
                        <pre className="overflow-x-auto rounded-lg border bg-muted/30 p-2.5 text-xs">
                          {log.oldValueText}
                        </pre>
                      </div>
                    )}
                    {log.newValueText && (
                      <div className="space-y-1">
                        <p className="text-xs font-medium text-muted-foreground">
                          New Value
                        </p>
                        <pre className="overflow-x-auto rounded-lg border bg-muted/30 p-2.5 text-xs">
                          {log.newValueText}
                        </pre>
                      </div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          ))}

          {filtered.length > visibleLimit && (
            <div className="flex justify-center pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setVisibleLimit((prev) => prev + PAGE_SIZE)}
              >
                Show More ({filtered.length - visibleLimit} remaining)
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
