"use client";

import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import { PenaltyStatus, PenaltyType, PenaltyUnit } from "@prisma/client";
import {
  Ban,
  CheckCircle2,
  CreditCard,
  Plus,
  RotateCcw,
  ShieldAlert,
  X,
} from "lucide-react";
import {
  createManualAdjustmentAction,
  markPenaltyPaidAction,
  type PenaltyActionState,
  waivePenaltyAction,
} from "@/app/actions/penalties";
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

export type PenaltyLedgerItem = {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  taskTitle: string | null;
  type: PenaltyType;
  amount: number;
  reason: string;
  status: PenaltyStatus;
  waiveReason: string | null;
  createdAtLabel: string;
  createdDateKey: string;
};

export type PenaltyMemberOption = {
  id: string;
  name: string;
  email: string;
};

type PenaltyLedgerProps = {
  mode: "admin" | "member";
  penalties: PenaltyLedgerItem[];
  members?: PenaltyMemberOption[];
  penaltyUnit: PenaltyUnit;
};

const INITIAL_STATE: PenaltyActionState = { status: "idle" };

const SELECT_CLASSNAME =
  "flex h-9 w-full min-w-0 rounded-lg border border-input bg-transparent px-3 py-1 text-base shadow-xs transition-[color,box-shadow] outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 md:text-sm dark:bg-input/30";

function LedgerFeedback({ state }: { state: PenaltyActionState }) {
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

function PenaltyRow({
  item,
  isAdmin,
  penaltyUnit,
}: {
  item: PenaltyLedgerItem;
  isAdmin: boolean;
  penaltyUnit: PenaltyUnit;
}) {
  const [showWaive, setShowWaive] = useState(false);
  const [paidState, paidAction, paidPending] = useActionState(
    markPenaltyPaidAction,
    INITIAL_STATE
  );
  const [waiveState, waiveAction, waivePending] = useActionState(
    waivePenaltyAction,
    INITIAL_STATE
  );

  const statusVariant =
    item.status === PenaltyStatus.PAID
      ? "default"
      : item.status === PenaltyStatus.UNPAID
        ? "destructive"
        : "secondary";

  return (
    <div className="space-y-3 rounded-xl border bg-card p-4 shadow-xs">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={statusVariant}>{item.status}</Badge>
            <Badge variant="outline">{item.type}</Badge>
            <span className="font-semibold">
              {item.amount > 0 ? item.amount : item.amount} {penaltyUnit}
            </span>
            {isAdmin && (
              <span className="text-sm text-muted-foreground">
                · {item.userName} ({item.userEmail})
              </span>
            )}
          </div>

          <p className="text-sm">{item.reason}</p>

          <p className="text-xs text-muted-foreground">
            {item.taskTitle ? `Task: ${item.taskTitle} · ` : "Manual entry · "}
            Recorded {item.createdAtLabel} (Asia/Karachi)
          </p>

          {item.status === PenaltyStatus.WAIVED && item.waiveReason && (
            <p className="text-xs text-muted-foreground">
              Waive reason: {item.waiveReason}
            </p>
          )}
        </div>

        {isAdmin && item.status === PenaltyStatus.UNPAID && (
          <div className="flex flex-wrap items-center gap-2">
            <form action={paidAction}>
              <input type="hidden" name="penaltyId" value={item.id} />
              <Button type="submit" size="sm" disabled={paidPending || waivePending}>
                <CreditCard className="size-3.5" />
                {paidPending ? "Saving..." : "Mark Paid"}
              </Button>
            </form>

            <Button
              type="button"
              size="sm"
              variant={showWaive ? "secondary" : "outline"}
              onClick={() => setShowWaive((open) => !open)}
              disabled={paidPending || waivePending}
            >
              <Ban className="size-3.5" />
              Waive
            </Button>
          </div>
        )}
      </div>

      <LedgerFeedback state={paidState} />
      {!showWaive && <LedgerFeedback state={waiveState} />}

      {isAdmin && showWaive && item.status === PenaltyStatus.UNPAID && (
        <form
          action={waiveAction}
          className="space-y-3 rounded-lg border bg-muted/30 p-3"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-medium">Waive Penalty</p>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={() => setShowWaive(false)}
              aria-label="Close waive form"
            >
              <X className="size-3.5" />
            </Button>
          </div>

          <LedgerFeedback state={waiveState} />
          <input type="hidden" name="penaltyId" value={item.id} />

          <div className="space-y-1.5">
            <Label htmlFor={`waive-reason-${item.id}`}>
              Reason for waiving (required)
            </Label>
            <Input
              id={`waive-reason-${item.id}`}
              name="waiveReason"
              placeholder="Explain why this penalty is being waived..."
              maxLength={500}
              disabled={waivePending}
              required
            />
            {waiveState.fieldErrors?.waiveReason && (
              <p className="text-xs text-destructive">
                {waiveState.fieldErrors.waiveReason}
              </p>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <Button type="submit" size="sm" disabled={waivePending}>
              {waivePending ? "Waiving..." : "Confirm Waive"}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setShowWaive(false)}
              disabled={waivePending}
            >
              Cancel
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}

function ManualAdjustmentCard({
  members,
  penaltyUnit,
  onClose,
}: {
  members: PenaltyMemberOption[];
  penaltyUnit: PenaltyUnit;
  onClose: () => void;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [state, action, pending] = useActionState(
    createManualAdjustmentAction,
    INITIAL_STATE
  );

  useEffect(() => {
    if (state.status === "success") {
      formRef.current?.reset();
    }
  }, [state.status]);

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-4">
        <div>
          <CardTitle>Add Manual Adjustment</CardTitle>
          <CardDescription>
            Enter a positive whole number for an extra fine or a negative whole
            number (e.g. -50) for a credit. No task is required.
          </CardDescription>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={onClose}
          aria-label="Close manual adjustment form"
        >
          <X className="size-4" />
        </Button>
      </CardHeader>
      <CardContent>
        <form ref={formRef} action={action} className="space-y-4">
          <LedgerFeedback state={state} />

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="adj-userId">Member</Label>
              <select
                id="adj-userId"
                name="userId"
                disabled={pending}
                className={SELECT_CLASSNAME}
                required
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.email})
                  </option>
                ))}
              </select>
              {state.fieldErrors?.userId && (
                <p className="text-xs text-destructive">
                  {state.fieldErrors.userId}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="adj-amount">
                Amount ({penaltyUnit}, + fine / - credit)
              </Label>
              <Input
                id="adj-amount"
                name="amount"
                type="number"
                step={1}
                placeholder="e.g. 100 or -50"
                disabled={pending}
                required
              />
              {state.fieldErrors?.amount && (
                <p className="text-xs text-destructive">
                  {state.fieldErrors.amount}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="adj-specificPenalty">
                Specific Penalty (optional)
              </Label>
              <Input
                id="adj-specificPenalty"
                name="specificPenalty"
                type="text"
                placeholder="Optional: e.g. Late arrival, Policy violation..."
                maxLength={200}
                disabled={pending}
              />
              {state.fieldErrors?.specificPenalty && (
                <p className="text-xs text-destructive">
                  {state.fieldErrors.specificPenalty}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="adj-reason">Reason (required)</Label>
              <Input
                id="adj-reason"
                name="reason"
                placeholder="Explain this manual adjustment..."
                maxLength={500}
                disabled={pending}
                required
              />
              {state.fieldErrors?.reason && (
                <p className="text-xs text-destructive">
                  {state.fieldErrors.reason}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={pending}>
              {pending ? "Saving adjustment..." : "Save Adjustment"}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={pending}
            >
              Cancel
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

export function PenaltyLedger({
  mode,
  penalties,
  members = [],
  penaltyUnit,
}: PenaltyLedgerProps) {
  const isAdmin = mode === "admin";
  const [showAdjustment, setShowAdjustment] = useState(false);
  const [memberFilter, setMemberFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | PenaltyStatus>("ALL");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const filtered = useMemo(() => {
    return penalties.filter((item) => {
      if (isAdmin && memberFilter !== "ALL" && item.userId !== memberFilter) {
        return false;
      }
      if (statusFilter !== "ALL" && item.status !== statusFilter) {
        return false;
      }
      if (fromDate && item.createdDateKey < fromDate) {
        return false;
      }
      if (toDate && item.createdDateKey > toDate) {
        return false;
      }
      return true;
    });
  }, [penalties, isAdmin, memberFilter, statusFilter, fromDate, toDate]);

  const totals = useMemo(() => {
    let unpaid = 0;
    let paid = 0;
    let waived = 0;
    for (const item of filtered) {
      if (item.status === PenaltyStatus.UNPAID) unpaid += item.amount;
      else if (item.status === PenaltyStatus.PAID) paid += item.amount;
      else waived += item.amount;
    }
    return { unpaid, paid, waived };
  }, [filtered]);

  const hasFilters =
    (isAdmin && memberFilter !== "ALL") ||
    statusFilter !== "ALL" ||
    fromDate !== "" ||
    toDate !== "";

  return (
    <div className="space-y-6">
      {isAdmin && (
        <div className="flex justify-end">
          <Button
            type="button"
            onClick={() => setShowAdjustment((open) => !open)}
          >
            <Plus className="size-4" />
            {showAdjustment ? "Hide Manual Adjustment" : "Add Manual Adjustment"}
          </Button>
        </div>
      )}

      {isAdmin && showAdjustment && (
        <ManualAdjustmentCard
          members={members}
          penaltyUnit={penaltyUnit}
          onClose={() => setShowAdjustment(false)}
        />
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Unpaid Total</CardDescription>
            <CardTitle className="text-2xl">
              {totals.unpaid} {penaltyUnit}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Paid Total</CardDescription>
            <CardTitle className="text-2xl">
              {totals.paid} {penaltyUnit}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Waived Total</CardDescription>
            <CardTitle className="text-2xl">
              {totals.waived} {penaltyUnit}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Matching Penalties</CardDescription>
            <CardTitle className="text-2xl">{filtered.length}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-base">Filters</CardTitle>
            {hasFilters && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setMemberFilter("ALL");
                  setStatusFilter("ALL");
                  setFromDate("");
                  setToDate("");
                }}
              >
                <RotateCcw className="size-3.5" />
                Reset Filters
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {isAdmin && (
              <div className="space-y-1.5">
                <Label htmlFor="filter-member">Member</Label>
                <select
                  id="filter-member"
                  value={memberFilter}
                  onChange={(e) => setMemberFilter(e.target.value)}
                  className={SELECT_CLASSNAME}
                >
                  <option value="ALL">All Members</option>
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.email})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="filter-status">Status</Label>
              <select
                id="filter-status"
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as "ALL" | PenaltyStatus)
                }
                className={SELECT_CLASSNAME}
              >
                <option value="ALL">All Statuses</option>
                <option value={PenaltyStatus.UNPAID}>UNPAID</option>
                <option value={PenaltyStatus.PAID}>PAID</option>
                <option value={PenaltyStatus.WAIVED}>WAIVED</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="filter-from">From Date (Asia/Karachi)</Label>
              <Input
                id="filter-from"
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="filter-to">To Date (Asia/Karachi)</Label>
              <Input
                id="filter-to"
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {filtered.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            {penalties.length === 0
              ? "No penalties have been recorded yet."
              : "No penalties match your current filters."}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => (
            <PenaltyRow
              key={item.id}
              item={item}
              isAdmin={isAdmin}
              penaltyUnit={penaltyUnit}
            />
          ))}
        </div>
      )}
    </div>
  );
}
