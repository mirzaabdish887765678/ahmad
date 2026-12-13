"use client";

import { useActionState, useMemo, useState } from "react";
import { AssignmentStatus } from "@prisma/client";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  Search,
  Send,
  ShieldAlert,
} from "lucide-react";
import {
  submitAssignmentAction,
  type SubmissionActionState,
} from "@/app/actions/submissions";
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

export type MemberTaskItem = {
  assignmentId: string;
  title: string;
  description: string;
  category: string;
  status: AssignmentStatus;
  isOverdue: boolean;
  canSubmit: boolean;
  isExtended: boolean;
  effectiveDeadlineLabel: string;
  onTimeCutoffLabel: string;
  missedCutoffLabel: string;
  timeLeftLabel: string;
  submittedAtLabel: string | null;
  note: string | null;
  proofUrl: string | null;
};

const INITIAL_STATE: SubmissionActionState = { status: "idle" };

const TEXTAREA_CLASSNAME =
  "flex min-h-20 w-full min-w-0 rounded-lg border border-input bg-transparent px-3 py-2 text-base shadow-xs transition-[color,box-shadow] outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 md:text-sm dark:bg-input/30";

function SubmissionFeedback({ state }: { state: SubmissionActionState }) {
  if (state.status === "idle" || !state.message) return null;

  if (state.status === "error") {
    return (
      <div
        role="alert"
        className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-sm text-destructive"
      >
        <ShieldAlert className="mt-0.5 size-4 shrink-0" />
        <span>{state.message}</span>
      </div>
    );
  }

  return (
    <div
      role="status"
      className="flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2.5 text-sm text-emerald-700 dark:text-emerald-300"
    >
      <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
      <span>{state.message}</span>
    </div>
  );
}

function MemberTaskCard({ item }: { item: MemberTaskItem }) {
  const [state, action, pending] = useActionState(
    submitAssignmentAction,
    INITIAL_STATE
  );

  const badgeVariant =
    item.status === AssignmentStatus.ON_TIME
      ? "default"
      : item.status === AssignmentStatus.MISSED
        ? "destructive"
        : "secondary";

  return (
    <Card>
      <CardHeader className="space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle className="text-lg">{item.title}</CardTitle>
              <Badge variant="outline">{item.category}</Badge>
            </div>
            <CardDescription className="whitespace-pre-wrap">
              {item.description}
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant={badgeVariant}>{item.status}</Badge>
            {item.isOverdue && <Badge variant="destructive">Overdue</Badge>}
          </div>
        </div>

        <div className="grid gap-2 rounded-lg border bg-muted/20 p-3 text-xs text-muted-foreground sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <span className="block font-medium text-foreground">
              Deadline (Asia/Karachi)
            </span>
            <span>
              {item.effectiveDeadlineLabel}
              {item.isExtended ? " (Extended)" : ""}
            </span>
          </div>
          <div>
            <span className="block font-medium text-foreground">
              On-Time Cutoff
            </span>
            <span>{item.onTimeCutoffLabel}</span>
          </div>
          <div>
            <span className="block font-medium text-foreground">
              Missed Cutoff
            </span>
            <span>{item.missedCutoffLabel}</span>
          </div>
          <div>
            <span className="block font-medium text-foreground">Time Left</span>
            <span className="inline-flex items-center gap-1">
              <Clock className="size-3" />
              {item.timeLeftLabel}
            </span>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {item.isOverdue && item.canSubmit && (
          <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <span>
              This task is past its on-time cutoff. Submitting now will mark it{" "}
              <strong>LATE</strong>.
            </span>
          </div>
        )}

        {item.canSubmit ? (
          <form action={action} className="space-y-4">
            <SubmissionFeedback state={state} />
            <input
              type="hidden"
              name="assignmentId"
              value={item.assignmentId}
            />

            <div className="space-y-1.5">
              <Label htmlFor={`note-${item.assignmentId}`}>
                Work Note (note and/or link required)
              </Label>
              <textarea
                id={`note-${item.assignmentId}`}
                name="note"
                placeholder="Summarize what you completed..."
                maxLength={2000}
                disabled={pending}
                className={TEXTAREA_CLASSNAME}
              />
              {state.fieldErrors?.note && (
                <p className="text-xs text-destructive">
                  {state.fieldErrors.note}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor={`proof-${item.assignmentId}`}>
                Proof Link (http:// or https://, optional)
              </Label>
              <Input
                id={`proof-${item.assignmentId}`}
                name="proofUrl"
                type="url"
                placeholder="https://github.com/... or https://drive.google.com/..."
                maxLength={1000}
                disabled={pending}
              />
              {state.fieldErrors?.proofUrl && (
                <p className="text-xs text-destructive">
                  {state.fieldErrors.proofUrl}
                </p>
              )}
            </div>

            <Button type="submit" disabled={pending}>
              <Send className="size-3.5" />
              {pending ? "Submitting..." : "Mark Complete"}
            </Button>
          </form>
        ) : item.submittedAtLabel ? (
          <div className="space-y-2 rounded-lg border bg-muted/20 p-3 text-sm">
            <p className="font-medium">
              Submitted on {item.submittedAtLabel} (Asia/Karachi)
            </p>
            {item.note && (
              <p className="whitespace-pre-wrap text-muted-foreground">
                Note: {item.note}
              </p>
            )}
            {item.proofUrl && (
              <p>
                <a
                  href={item.proofUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-primary underline"
                >
                  Open Proof Link
                  <ExternalLink className="size-3.5" />
                </a>
              </p>
            )}
          </div>
        ) : (
          <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-sm text-destructive">
            Submission blocked: the missed cutoff has passed. Contact an admin
            if an extension or override is needed.
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function MemberTasksList({ items }: { items: MemberTaskItem[] }) {
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "ALL" | "PENDING" | "COMPLETED" | "MISSED"
  >("ALL");

  const counts = useMemo(() => {
    let pending = 0;
    let completed = 0;
    let missed = 0;
    for (const item of items) {
      if (item.status === AssignmentStatus.PENDING) pending += 1;
      else if (item.status === AssignmentStatus.MISSED) missed += 1;
      else completed += 1;
    }
    return { pending, completed, missed };
  }, [items]);

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return items.filter((item) => {
      if (
        statusFilter === "PENDING" &&
        item.status !== AssignmentStatus.PENDING
      ) {
        return false;
      }
      if (
        statusFilter === "COMPLETED" &&
        item.status !== AssignmentStatus.ON_TIME &&
        item.status !== AssignmentStatus.LATE
      ) {
        return false;
      }
      if (
        statusFilter === "MISSED" &&
        item.status !== AssignmentStatus.MISSED
      ) {
        return false;
      }
      if (!normalized) return true;
      return (
        item.title.toLowerCase().includes(normalized) ||
        item.description.toLowerCase().includes(normalized) ||
        item.category.toLowerCase().includes(normalized)
      );
    });
  }, [items, query, statusFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative max-w-sm flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search your tasks..."
            className="pl-9"
            aria-label="Search tasks"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              { key: "ALL", label: `All (${items.length})` },
              { key: "PENDING", label: `Pending (${counts.pending})` },
              { key: "COMPLETED", label: `Completed (${counts.completed})` },
              { key: "MISSED", label: `Missed (${counts.missed})` },
            ] as const
          ).map((tab) => (
            <Button
              key={tab.key}
              type="button"
              size="sm"
              variant={statusFilter === tab.key ? "default" : "outline"}
              onClick={() => setStatusFilter(tab.key)}
            >
              {tab.label}
            </Button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            {items.length === 0
              ? "You have no tasks assigned yet."
              : "No tasks match your current filter."}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {filtered.map((item) => (
            <MemberTaskCard key={item.assignmentId} item={item} />
          ))}
        </div>
      )}
    </div>
  );
}
