"use client";

import { useActionState, useEffect, useRef } from "react";
import { PenaltyUnit } from "@prisma/client";
import {
  CheckCircle2,
  Plus,
  Save,
  ShieldAlert,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import {
  createPenaltyRuleAction,
  deletePenaltyRuleAction,
  type SettingsActionState,
  updatePenaltyRuleAction,
  updateSystemSettingsAction,
} from "@/app/actions/settings";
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

export type SettingsData = {
  defaultLatePenalty: number;
  defaultMissedPenalty: number;
  defaultGraceMinutes: number;
  lateWindowHours: number;
  penaltyUnit: PenaltyUnit;
  autoPenaltyEnabled: boolean;
};

export type PenaltyRuleItem = {
  id: string;
  minHoursLate: number;
  maxHoursLate: number;
  amount: number;
  isActive: boolean;
};

const INITIAL_STATE: SettingsActionState = { status: "idle" };

const SELECT_CLASSNAME =
  "flex h-9 w-full min-w-0 rounded-lg border border-input bg-transparent px-3 py-1 text-base shadow-xs transition-[color,box-shadow] outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 md:text-sm dark:bg-input/30";

function SettingsFeedback({ state }: { state: SettingsActionState }) {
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

function GlobalSettingsCard({ settings }: { settings: SettingsData }) {
  const [state, action, pending] = useActionState(
    updateSystemSettingsAction,
    INITIAL_STATE
  );

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="size-4 text-muted-foreground" />
          <CardTitle>Global Rules &amp; Defaults</CardTitle>
        </div>
        <CardDescription>
          Changing grace minutes or late window affects pending tasks only.
          Changing the unit label (Points or PKR) does not convert existing
          penalty amounts.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form action={action} className="space-y-4">
          <SettingsFeedback state={state} />

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-2">
              <Label htmlFor="defaultLatePenalty">
                Default Late Penalty ({settings.penaltyUnit})
              </Label>
              <Input
                id="defaultLatePenalty"
                name="defaultLatePenalty"
                type="number"
                min={0}
                step={1}
                defaultValue={settings.defaultLatePenalty}
                disabled={pending}
                required
              />
              {state.fieldErrors?.defaultLatePenalty && (
                <p className="text-xs text-destructive">
                  {state.fieldErrors.defaultLatePenalty}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="defaultMissedPenalty">
                Default Missed Penalty ({settings.penaltyUnit})
              </Label>
              <Input
                id="defaultMissedPenalty"
                name="defaultMissedPenalty"
                type="number"
                min={0}
                step={1}
                defaultValue={settings.defaultMissedPenalty}
                disabled={pending}
                required
              />
              {state.fieldErrors?.defaultMissedPenalty && (
                <p className="text-xs text-destructive">
                  {state.fieldErrors.defaultMissedPenalty}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="defaultGraceMinutes">Default Grace (minutes)</Label>
              <Input
                id="defaultGraceMinutes"
                name="defaultGraceMinutes"
                type="number"
                min={0}
                step={1}
                defaultValue={settings.defaultGraceMinutes}
                disabled={pending}
                required
              />
              {state.fieldErrors?.defaultGraceMinutes && (
                <p className="text-xs text-destructive">
                  {state.fieldErrors.defaultGraceMinutes}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="lateWindowHours">Late Window (hours)</Label>
              <Input
                id="lateWindowHours"
                name="lateWindowHours"
                type="number"
                min={0}
                step={1}
                defaultValue={settings.lateWindowHours}
                disabled={pending}
                required
              />
              {state.fieldErrors?.lateWindowHours && (
                <p className="text-xs text-destructive">
                  {state.fieldErrors.lateWindowHours}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="penaltyUnit">Penalty Unit Label</Label>
              <select
                id="penaltyUnit"
                name="penaltyUnit"
                defaultValue={settings.penaltyUnit}
                disabled={pending}
                className={SELECT_CLASSNAME}
              >
                <option value={PenaltyUnit.Points}>Points</option>
                <option value={PenaltyUnit.PKR}>PKR</option>
              </select>
              {state.fieldErrors?.penaltyUnit && (
                <p className="text-xs text-destructive">
                  {state.fieldErrors.penaltyUnit}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="autoPenaltyEnabled">Automatic Penalties</Label>
              <select
                id="autoPenaltyEnabled"
                name="autoPenaltyEnabled"
                defaultValue={settings.autoPenaltyEnabled ? "true" : "false"}
                disabled={pending}
                className={SELECT_CLASSNAME}
              >
                <option value="true">Enabled (ON)</option>
                <option value="false">Disabled (OFF)</option>
              </select>
              {state.fieldErrors?.autoPenaltyEnabled && (
                <p className="text-xs text-destructive">
                  {state.fieldErrors.autoPenaltyEnabled}
                </p>
              )}
            </div>
          </div>

          <Button type="submit" disabled={pending}>
            <Save className="size-3.5" />
            {pending ? "Saving settings..." : "Save System Settings"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

function TierRuleRow({
  rule,
  penaltyUnit,
}: {
  rule: PenaltyRuleItem;
  penaltyUnit: PenaltyUnit;
}) {
  const [updateState, updateAction, updatePending] = useActionState(
    updatePenaltyRuleAction,
    INITIAL_STATE
  );
  const [deleteState, deleteAction, deletePending] = useActionState(
    deletePenaltyRuleAction,
    INITIAL_STATE
  );

  return (
    <div className="space-y-3 rounded-lg border p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-sm font-medium">
          <span>
            &gt; {rule.minHoursLate}h up to {rule.maxHoursLate}h late
          </span>
          <Badge variant="outline">
            {rule.amount} {penaltyUnit}
          </Badge>
          <Badge variant={rule.isActive ? "default" : "secondary"}>
            {rule.isActive ? "Active" : "Inactive"}
          </Badge>
        </div>

        <form action={deleteAction}>
          <input type="hidden" name="ruleId" value={rule.id} />
          <Button
            type="submit"
            variant="destructive"
            size="xs"
            disabled={deletePending}
          >
            <Trash2 className="size-3" />
            {deletePending ? "Removing..." : "Delete"}
          </Button>
        </form>
      </div>

      <SettingsFeedback state={updateState} />
      <SettingsFeedback state={deleteState} />

      <form
        action={updateAction}
        className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5"
      >
        <input type="hidden" name="ruleId" value={rule.id} />

        <div className="space-y-1">
          <Label htmlFor={`min-${rule.id}`}>Min Hours Late (&gt;)</Label>
          <Input
            id={`min-${rule.id}`}
            name="minHoursLate"
            type="number"
            min={0}
            step="any"
            defaultValue={rule.minHoursLate}
            disabled={updatePending}
            required
          />
        </div>

        <div className="space-y-1">
          <Label htmlFor={`max-${rule.id}`}>Max Hours Late (&le;)</Label>
          <Input
            id={`max-${rule.id}`}
            name="maxHoursLate"
            type="number"
            min={0}
            step="any"
            defaultValue={rule.maxHoursLate}
            disabled={updatePending}
            required
          />
        </div>

        <div className="space-y-1">
          <Label htmlFor={`amount-${rule.id}`}>Amount ({penaltyUnit})</Label>
          <Input
            id={`amount-${rule.id}`}
            name="amount"
            type="number"
            min={0}
            step={1}
            defaultValue={rule.amount}
            disabled={updatePending}
            required
          />
        </div>

        <div className="space-y-1">
          <Label htmlFor={`active-${rule.id}`}>Status</Label>
          <select
            id={`active-${rule.id}`}
            name="isActive"
            defaultValue={rule.isActive ? "true" : "false"}
            disabled={updatePending}
            className={SELECT_CLASSNAME}
          >
            <option value="true">Active</option>
            <option value="false">Inactive</option>
          </select>
        </div>

        <div className="flex items-end">
          <Button
            type="submit"
            size="sm"
            variant="outline"
            className="w-full"
            disabled={updatePending}
          >
            {updatePending ? "Saving..." : "Update Tier"}
          </Button>
        </div>
      </form>
    </div>
  );
}

function LatePenaltyTiersCard({
  rules,
  penaltyUnit,
}: {
  rules: PenaltyRuleItem[];
  penaltyUnit: PenaltyUnit;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [createState, createAction, createPending] = useActionState(
    createPenaltyRuleAction,
    INITIAL_STATE
  );

  useEffect(() => {
    if (createState.status === "success") {
      formRef.current?.reset();
    }
  }, [createState.status]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Late Penalty Tier Rules</CardTitle>
        <CardDescription>
          Hours are counted after the on-time cutoff using half-open intervals
          (more than Min hours and up to Max hours, e.g. 0 to 6 and 6 to 24).
          Active tiers cannot overlap.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <form
          ref={formRef}
          action={createAction}
          className="space-y-4 rounded-lg border bg-muted/20 p-4"
        >
          <p className="text-sm font-medium">Add New Tier Rule</p>
          <SettingsFeedback state={createState} />

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="space-y-1.5">
              <Label htmlFor="new-minHoursLate">Min Hours Late (&gt;)</Label>
              <Input
                id="new-minHoursLate"
                name="minHoursLate"
                type="number"
                min={0}
                step="any"
                placeholder="0"
                disabled={createPending}
                required
              />
              {createState.fieldErrors?.minHoursLate && (
                <p className="text-xs text-destructive">
                  {createState.fieldErrors.minHoursLate}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="new-maxHoursLate">Max Hours Late (&le;)</Label>
              <Input
                id="new-maxHoursLate"
                name="maxHoursLate"
                type="number"
                min={0}
                step="any"
                placeholder="6"
                disabled={createPending}
                required
              />
              {createState.fieldErrors?.maxHoursLate && (
                <p className="text-xs text-destructive">
                  {createState.fieldErrors.maxHoursLate}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="new-amount">Amount ({penaltyUnit})</Label>
              <Input
                id="new-amount"
                name="amount"
                type="number"
                min={0}
                step={1}
                placeholder="50"
                disabled={createPending}
                required
              />
              {createState.fieldErrors?.amount && (
                <p className="text-xs text-destructive">
                  {createState.fieldErrors.amount}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="new-isActive">Status</Label>
              <select
                id="new-isActive"
                name="isActive"
                defaultValue="true"
                disabled={createPending}
                className={SELECT_CLASSNAME}
              >
                <option value="true">Active</option>
                <option value="false">Inactive</option>
              </select>
            </div>

            <div className="flex items-end">
              <Button type="submit" className="w-full" disabled={createPending}>
                <Plus className="size-3.5" />
                {createPending ? "Adding..." : "Add Tier"}
              </Button>
            </div>
          </div>
        </form>

        {rules.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No tier rules configured. Late submissions without a task custom
            penalty will use the default late penalty.
          </p>
        ) : (
          <div className="space-y-3">
            {rules.map((rule) => (
              <TierRuleRow
                key={rule.id}
                rule={rule}
                penaltyUnit={penaltyUnit}
              />
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function SettingsManager({
  settings,
  rules,
}: {
  settings: SettingsData;
  rules: PenaltyRuleItem[];
}) {
  return (
    <div className="space-y-6">
      <GlobalSettingsCard settings={settings} />
      <LatePenaltyTiersCard rules={rules} penaltyUnit={settings.penaltyUnit} />
    </div>
  );
}
