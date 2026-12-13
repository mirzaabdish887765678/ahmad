"use client";

import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import { AssignmentStatus, PenaltyUnit } from "@prisma/client";
import {
  ArrowRightLeft,
  CalendarClock,
  CheckCircle2,
  Pencil,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import {
  addTaskAssigneesAction,
  createTaskAction,
  extendDeadlineAction,
  overrideAssignmentStatusAction,
  reassignAssignmentAction,
  softDeleteTaskAction,
  updateTaskAction,
  type TaskActionState,
} from "@/app/actions/tasks";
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

export type ActiveMemberOption = {
  id: string;
  name: string;
  email: string;
};

export type AdminAssignmentItem = {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  userIsActive: boolean;
  status: AssignmentStatus;
  isOverdue: boolean;
  isExtended: boolean;
  effectiveDeadlineLabel: string;
  effectiveDeadlineInput: string;
  onTimeCutoffLabel: string;
  missedCutoffLabel: string;
  submittedAtLabel: string | null;
  note: string | null;
  proofUrl: string | null;
  adminNote: string | null;
};

export type AdminTaskItem = {
  id: string;
  title: string;
  description: string;
  category: string;
  dueDateLabel: string;
  dueDateInput: string;
  graceMinutes: number | null;
  customLatePenalty: number | null;
  customMissedPenalty: number | null;
  assignments: AdminAssignmentItem[];
};

export type TaskSettingsSummary = {
  defaultGraceMinutes: number;
  defaultLatePenalty: number;
  defaultMissedPenalty: number;
  lateWindowHours: number;
  penaltyUnit: PenaltyUnit;
};

type TasksAdminManagerProps = {
  tasks: AdminTaskItem[];
  activeMembers: ActiveMemberOption[];
  settings: TaskSettingsSummary;
  defaultDueDateInput: string;
};

const INITIAL_STATE: TaskActionState = { status: "idle" };

const TEXTAREA_CLASSNAME =
  "flex min-h-20 w-full min-w-0 rounded-lg border border-input bg-transparent px-3 py-2 text-base shadow-xs transition-[color,box-shadow] outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 md:text-sm dark:bg-input/30";

const SELECT_CLASSNAME =
  "flex h-9 w-full min-w-0 rounded-lg border border-input bg-transparent px-3 py-1 text-base shadow-xs transition-[color,box-shadow] outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 md:text-sm dark:bg-input/30";

const CATEGORY_SUGGESTIONS = [
  "General",
  "Development",
  "Design",
  "Documentation",
  "Operations",
  "Testing",
];

function ActionFeedback({ state }: { state: TaskActionState }) {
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

function StatusBadge({
  status,
  isOverdue,
}: {
  status: AssignmentStatus;
  isOverdue: boolean;
}) {
  const variant =
    status === AssignmentStatus.ON_TIME
      ? "default"
      : status === AssignmentStatus.MISSED
        ? "destructive"
        : "secondary";

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Badge variant={variant}>{status}</Badge>
      {isOverdue && <Badge variant="destructive">Overdue</Badge>}
    </div>
  );
}

function CreateTaskCard({
  activeMembers,
  settings,
  defaultDueDateInput,
  onClose,
}: {
  activeMembers: ActiveMemberOption[];
  settings: TaskSettingsSummary;
  defaultDueDateInput: string;
  onClose: () => void;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [assignMode, setAssignMode] = useState<"ALL_ACTIVE" | "SELECTED">(
    "ALL_ACTIVE"
  );
  const [state, action, pending] = useActionState(
    createTaskAction,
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
          <CardTitle>Create Task</CardTitle>
          <CardDescription>
            Due dates use Pakistan Standard Time (Asia/Karachi) and are stored
            in UTC. Leave custom grace or penalties blank to use system defaults
            ({settings.defaultGraceMinutes} min grace, {settings.defaultLatePenalty}{" "}
            {settings.penaltyUnit} late, {settings.defaultMissedPenalty}{" "}
            {settings.penaltyUnit} missed).
          </CardDescription>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={onClose}
          aria-label="Close create task form"
        >
          <X className="size-4" />
        </Button>
      </CardHeader>
      <CardContent>
        <form ref={formRef} action={action} className="space-y-4">
          <ActionFeedback state={state} />

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="create-title">Title</Label>
              <Input
                id="create-title"
                name="title"
                placeholder="Weekly Sprint Report"
                maxLength={150}
                disabled={pending}
                required
              />
              {state.fieldErrors?.title && (
                <p className="text-xs text-destructive">
                  {state.fieldErrors.title}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="create-category">Category</Label>
              <Input
                id="create-category"
                name="category"
                list="task-category-suggestions"
                placeholder="General"
                maxLength={80}
                disabled={pending}
                required
              />
              <datalist id="task-category-suggestions">
                {CATEGORY_SUGGESTIONS.map((item) => (
                  <option key={item} value={item} />
                ))}
              </datalist>
              {state.fieldErrors?.category && (
                <p className="text-xs text-destructive">
                  {state.fieldErrors.category}
                </p>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="create-description">Description</Label>
            <textarea
              id="create-description"
              name="description"
              placeholder="Explain what needs to be completed and what proof link or note is expected..."
              maxLength={5000}
              disabled={pending}
              className={TEXTAREA_CLASSNAME}
              required
            />
            {state.fieldErrors?.description && (
              <p className="text-xs text-destructive">
                {state.fieldErrors.description}
              </p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-2">
              <Label htmlFor="create-dueDate">
                Due Date &amp; Time (Asia/Karachi)
              </Label>
              <Input
                id="create-dueDate"
                name="dueDate"
                type="datetime-local"
                defaultValue={defaultDueDateInput}
                disabled={pending}
                required
              />
              {state.fieldErrors?.dueDate && (
                <p className="text-xs text-destructive">
                  {state.fieldErrors.dueDate}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="create-grace">
                Custom Grace (min, optional)
              </Label>
              <Input
                id="create-grace"
                name="graceMinutes"
                type="number"
                min={0}
                step={1}
                placeholder={`Default: ${settings.defaultGraceMinutes}`}
                disabled={pending}
              />
              {state.fieldErrors?.graceMinutes && (
                <p className="text-xs text-destructive">
                  {state.fieldErrors.graceMinutes}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="create-latePenalty">
                Custom Late ({settings.penaltyUnit}, optional)
              </Label>
              <Input
                id="create-latePenalty"
                name="customLatePenalty"
                type="number"
                min={0}
                step={1}
                placeholder={`Default: ${settings.defaultLatePenalty}`}
                disabled={pending}
              />
              {state.fieldErrors?.customLatePenalty && (
                <p className="text-xs text-destructive">
                  {state.fieldErrors.customLatePenalty}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="create-missedPenalty">
                Custom Missed ({settings.penaltyUnit}, optional)
              </Label>
              <Input
                id="create-missedPenalty"
                name="customMissedPenalty"
                type="number"
                min={0}
                step={1}
                placeholder={`Default: ${settings.defaultMissedPenalty}`}
                disabled={pending}
              />
              {state.fieldErrors?.customMissedPenalty && (
                <p className="text-xs text-destructive">
                  {state.fieldErrors.customMissedPenalty}
                </p>
              )}
            </div>
          </div>

          <div className="space-y-3 rounded-lg border bg-muted/20 p-4">
            <Label>Assign To</Label>
            <div className="flex flex-wrap gap-4 text-sm">
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="radio"
                  name="assignMode"
                  value="ALL_ACTIVE"
                  checked={assignMode === "ALL_ACTIVE"}
                  onChange={() => setAssignMode("ALL_ACTIVE")}
                  disabled={pending}
                />
                <span>
                  All Active Members ({activeMembers.length})
                </span>
              </label>

              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="radio"
                  name="assignMode"
                  value="SELECTED"
                  checked={assignMode === "SELECTED"}
                  onChange={() => setAssignMode("SELECTED")}
                  disabled={pending}
                />
                <span>Select Specific Active Members</span>
              </label>
            </div>

            {assignMode === "SELECTED" && (
              <div className="grid gap-2 pt-2 sm:grid-cols-2 lg:grid-cols-3">
                {activeMembers.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    No active members available. Add members first.
                  </p>
                ) : (
                  activeMembers.map((member) => (
                    <label
                      key={member.id}
                      className="flex cursor-pointer items-center gap-2 rounded-md border bg-background px-3 py-2 text-sm"
                    >
                      <input
                        type="checkbox"
                        name="assigneeIds"
                        value={member.id}
                        disabled={pending}
                      />
                      <span className="truncate font-medium">
                        {member.name}
                      </span>
                    </label>
                  ))
                )}
              </div>
            )}

            {state.fieldErrors?.assigneeIds && (
              <p className="text-xs text-destructive">
                {state.fieldErrors.assigneeIds}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" disabled={pending}>
              {pending ? "Creating task..." : "Create & Assign Task"}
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

function EditTaskPanel({
  task,
  settings,
  onClose,
}: {
  task: AdminTaskItem;
  settings: TaskSettingsSummary;
  onClose: () => void;
}) {
  const [state, action, pending] = useActionState(
    updateTaskAction,
    INITIAL_STATE
  );

  return (
    <form
      action={action}
      className="space-y-4 rounded-lg border bg-muted/30 p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold">Edit Task</p>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          onClick={onClose}
          aria-label="Close edit task form"
        >
          <X className="size-3.5" />
        </Button>
      </div>

      <ActionFeedback state={state} />
      <input type="hidden" name="taskId" value={task.id} />

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor={`edit-title-${task.id}`}>Title</Label>
          <Input
            id={`edit-title-${task.id}`}
            name="title"
            defaultValue={task.title}
            maxLength={150}
            disabled={pending}
            required
          />
          {state.fieldErrors?.title && (
            <p className="text-xs text-destructive">{state.fieldErrors.title}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={`edit-category-${task.id}`}>Category</Label>
          <Input
            id={`edit-category-${task.id}`}
            name="category"
            defaultValue={task.category}
            maxLength={80}
            disabled={pending}
            required
          />
          {state.fieldErrors?.category && (
            <p className="text-xs text-destructive">
              {state.fieldErrors.category}
            </p>
          )}
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor={`edit-desc-${task.id}`}>Description</Label>
        <textarea
          id={`edit-desc-${task.id}`}
          name="description"
          defaultValue={task.description}
          maxLength={5000}
          disabled={pending}
          className={TEXTAREA_CLASSNAME}
          required
        />
        {state.fieldErrors?.description && (
          <p className="text-xs text-destructive">
            {state.fieldErrors.description}
          </p>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-1.5">
          <Label htmlFor={`edit-due-${task.id}`}>Due Date (Asia/Karachi)</Label>
          <Input
            id={`edit-due-${task.id}`}
            name="dueDate"
            type="datetime-local"
            defaultValue={task.dueDateInput}
            disabled={pending}
            required
          />
          {state.fieldErrors?.dueDate && (
            <p className="text-xs text-destructive">
              {state.fieldErrors.dueDate}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={`edit-grace-${task.id}`}>Custom Grace (min)</Label>
          <Input
            id={`edit-grace-${task.id}`}
            name="graceMinutes"
            type="number"
            min={0}
            step={1}
            defaultValue={task.graceMinutes ?? ""}
            placeholder={`Default: ${settings.defaultGraceMinutes}`}
            disabled={pending}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={`edit-late-${task.id}`}>
            Custom Late ({settings.penaltyUnit})
          </Label>
          <Input
            id={`edit-late-${task.id}`}
            name="customLatePenalty"
            type="number"
            min={0}
            step={1}
            defaultValue={task.customLatePenalty ?? ""}
            placeholder={`Default: ${settings.defaultLatePenalty}`}
            disabled={pending}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={`edit-missed-${task.id}`}>
            Custom Missed ({settings.penaltyUnit})
          </Label>
          <Input
            id={`edit-missed-${task.id}`}
            name="customMissedPenalty"
            type="number"
            min={0}
            step={1}
            defaultValue={task.customMissedPenalty ?? ""}
            placeholder={`Default: ${settings.defaultMissedPenalty}`}
            disabled={pending}
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "Saving..." : "Save Task"}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onClose}
          disabled={pending}
        >
          Close
        </Button>
      </div>
    </form>
  );
}

function ExtendDeadlinePanel({
  taskId,
  scope,
  assignment,
  defaultDateInput,
  onClose,
}: {
  taskId: string;
  scope: "ALL" | "ONE";
  assignment?: AdminAssignmentItem;
  defaultDateInput: string;
  onClose: () => void;
}) {
  const [state, action, pending] = useActionState(
    extendDeadlineAction,
    INITIAL_STATE
  );

  return (
    <form
      action={action}
      className="space-y-3 rounded-lg border bg-muted/30 p-3"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium">
          {scope === "ALL"
            ? "Extend Deadline for All Unsubmitted Members"
            : `Extend Deadline for ${assignment?.userName}`}
        </p>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          onClick={onClose}
          aria-label="Close extend deadline form"
        >
          <X className="size-3.5" />
        </Button>
      </div>

      <ActionFeedback state={state} />
      <input type="hidden" name="taskId" value={taskId} />
      <input type="hidden" name="scope" value={scope} />
      {assignment && (
        <input type="hidden" name="assignmentId" value={assignment.id} />
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor={`extend-date-${taskId}-${assignment?.id ?? "all"}`}>
            New Deadline (Asia/Karachi)
          </Label>
          <Input
            id={`extend-date-${taskId}-${assignment?.id ?? "all"}`}
            name="newDueDate"
            type="datetime-local"
            defaultValue={defaultDateInput}
            disabled={pending}
            required
          />
          {state.fieldErrors?.newDueDate && (
            <p className="text-xs text-destructive">
              {state.fieldErrors.newDueDate}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={`extend-reason-${taskId}-${assignment?.id ?? "all"}`}>
            Reason (optional)
          </Label>
          <Input
            id={`extend-reason-${taskId}-${assignment?.id ?? "all"}`}
            name="reason"
            placeholder="e.g. Requested extra time"
            maxLength={500}
            disabled={pending}
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "Extending..." : "Save Extension"}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onClose}
          disabled={pending}
        >
          Close
        </Button>
      </div>
    </form>
  );
}

function AddAssigneesPanel({
  task,
  unassignedMembers,
  onClose,
}: {
  task: AdminTaskItem;
  unassignedMembers: ActiveMemberOption[];
  onClose: () => void;
}) {
  const [state, action, pending] = useActionState(
    addTaskAssigneesAction,
    INITIAL_STATE
  );

  return (
    <form
      action={action}
      className="space-y-3 rounded-lg border bg-muted/30 p-3"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium">Add Active Members to Task</p>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          onClick={onClose}
          aria-label="Close add members form"
        >
          <X className="size-3.5" />
        </Button>
      </div>

      <ActionFeedback state={state} />
      <input type="hidden" name="taskId" value={task.id} />

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {unassignedMembers.map((member) => (
          <label
            key={member.id}
            className="flex cursor-pointer items-center gap-2 rounded-md border bg-background px-3 py-2 text-sm"
          >
            <input
              type="checkbox"
              name="assigneeIds"
              value={member.id}
              disabled={pending}
            />
            <span className="truncate">{member.name}</span>
          </label>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "Assigning..." : "Assign Selected"}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onClose}
          disabled={pending}
        >
          Close
        </Button>
      </div>
    </form>
  );
}

function ReassignPanel({
  assignment,
  availableTargets,
  onClose,
}: {
  assignment: AdminAssignmentItem;
  availableTargets: ActiveMemberOption[];
  onClose: () => void;
}) {
  const [state, action, pending] = useActionState(
    reassignAssignmentAction,
    INITIAL_STATE
  );

  return (
    <form
      action={action}
      className="space-y-3 rounded-lg border bg-muted/30 p-3"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium">
          Reassign from {assignment.userName}
        </p>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          onClick={onClose}
          aria-label="Close reassign form"
        >
          <X className="size-3.5" />
        </Button>
      </div>

      <ActionFeedback state={state} />
      <input type="hidden" name="assignmentId" value={assignment.id} />

      {availableTargets.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          All active members are already assigned to this task.
        </p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor={`reassign-user-${assignment.id}`}>
              New Assignee
            </Label>
            <select
              id={`reassign-user-${assignment.id}`}
              name="newUserId"
              disabled={pending}
              className={SELECT_CLASSNAME}
              required
            >
              {availableTargets.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.name} ({member.email})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor={`reassign-reason-${assignment.id}`}>
              Reason (optional)
            </Label>
            <Input
              id={`reassign-reason-${assignment.id}`}
              name="reason"
              placeholder="e.g. Member on leave"
              maxLength={500}
              disabled={pending}
            />
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {availableTargets.length > 0 && (
          <Button type="submit" size="sm" disabled={pending}>
            {pending ? "Reassigning..." : "Confirm Reassign"}
          </Button>
        )}
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onClose}
          disabled={pending}
        >
          Close
        </Button>
      </div>
    </form>
  );
}

function OverrideStatusPanel({
  assignment,
  onClose,
}: {
  assignment: AdminAssignmentItem;
  onClose: () => void;
}) {
  const [state, action, pending] = useActionState(
    overrideAssignmentStatusAction,
    INITIAL_STATE
  );

  return (
    <form
      action={action}
      className="space-y-3 rounded-lg border bg-muted/30 p-3"
    >
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-sm font-medium">
            Override Status for {assignment.userName}
          </p>
          <p className="text-xs text-muted-foreground">
            Automatically updates or waives unpaid penalties. Paid penalties
            never change automatically.
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          onClick={onClose}
          aria-label="Close override form"
        >
          <X className="size-3.5" />
        </Button>
      </div>

      <ActionFeedback state={state} />
      <input type="hidden" name="assignmentId" value={assignment.id} />

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor={`override-status-${assignment.id}`}>New Status</Label>
          <select
            id={`override-status-${assignment.id}`}
            name="targetStatus"
            defaultValue={assignment.status}
            disabled={pending}
            className={SELECT_CLASSNAME}
          >
            <option value={AssignmentStatus.ON_TIME}>ON_TIME</option>
            <option value={AssignmentStatus.LATE}>LATE</option>
            <option value={AssignmentStatus.MISSED}>MISSED</option>
            <option value={AssignmentStatus.PENDING}>PENDING (Reopen)</option>
          </select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={`override-reason-${assignment.id}`}>
            Reason (required)
          </Label>
          <Input
            id={`override-reason-${assignment.id}`}
            name="reason"
            placeholder="Explain why status is being overridden..."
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
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "Applying override..." : "Apply Override"}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onClose}
          disabled={pending}
        >
          Close
        </Button>
      </div>
    </form>
  );
}

function TaskCard({
  task,
  activeMembers,
  settings,
}: {
  task: AdminTaskItem;
  activeMembers: ActiveMemberOption[];
  settings: TaskSettingsSummary;
}) {
  const [taskPanel, setTaskPanel] = useState<
    "none" | "edit" | "extendAll" | "addMembers"
  >("none");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [activeAssignmentPanel, setActiveAssignmentPanel] = useState<{
    id: string;
    mode: "reassign" | "extend" | "override";
  } | null>(null);

  const [deleteState, deleteAction, deletePending] = useActionState(
    softDeleteTaskAction,
    INITIAL_STATE
  );

  const assignedUserIds = useMemo(
    () => new Set(task.assignments.map((a) => a.userId)),
    [task.assignments]
  );

  const unassignedActiveMembers = useMemo(
    () => activeMembers.filter((m) => !assignedUserIds.has(m.id)),
    [activeMembers, assignedUserIds]
  );

  const counts = useMemo(() => {
    const result = { PENDING: 0, ON_TIME: 0, LATE: 0, MISSED: 0, overdue: 0 };
    for (const a of task.assignments) {
      result[a.status] += 1;
      if (a.isOverdue) result.overdue += 1;
    }
    return result;
  }, [task.assignments]);

  return (
    <Card>
      <CardHeader className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle className="text-lg">{task.title}</CardTitle>
              <Badge variant="outline">{task.category}</Badge>
            </div>
            <CardDescription className="whitespace-pre-wrap">
              {task.description}
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant={taskPanel === "edit" ? "secondary" : "outline"}
              size="sm"
              onClick={() =>
                setTaskPanel(taskPanel === "edit" ? "none" : "edit")
              }
            >
              <Pencil className="size-3.5" />
              Edit
            </Button>

            <Button
              type="button"
              variant={taskPanel === "extendAll" ? "secondary" : "outline"}
              size="sm"
              onClick={() =>
                setTaskPanel(taskPanel === "extendAll" ? "none" : "extendAll")
              }
            >
              <CalendarClock className="size-3.5" />
              Extend All
            </Button>

            {unassignedActiveMembers.length > 0 && (
              <Button
                type="button"
                variant={taskPanel === "addMembers" ? "secondary" : "outline"}
                size="sm"
                onClick={() =>
                  setTaskPanel(
                    taskPanel === "addMembers" ? "none" : "addMembers"
                  )
                }
              >
                <UserPlus className="size-3.5" />
                Add Members
              </Button>
            )}

            {!confirmDelete ? (
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={() => setConfirmDelete(true)}
              >
                <Trash2 className="size-3.5" />
                Delete
              </Button>
            ) : (
              <form action={deleteAction} className="flex items-center gap-1.5">
                <input type="hidden" name="taskId" value={task.id} />
                <Button
                  type="submit"
                  variant="destructive"
                  size="sm"
                  disabled={deletePending}
                >
                  {deletePending ? "Deleting..." : "Confirm Soft Delete"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setConfirmDelete(false)}
                  disabled={deletePending}
                >
                  Cancel
                </Button>
              </form>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span>Due (PKT): {task.dueDateLabel}</span>
          <span>
            Grace:{" "}
            {task.graceMinutes !== null
              ? `${task.graceMinutes} min (custom)`
              : `${settings.defaultGraceMinutes} min (default)`}
          </span>
          {task.customLatePenalty !== null && (
            <span>
              Custom Late: {task.customLatePenalty} {settings.penaltyUnit}
            </span>
          )}
          {task.customMissedPenalty !== null && (
            <span>
              Custom Missed: {task.customMissedPenalty} {settings.penaltyUnit}
            </span>
          )}
        </div>

        <div className="flex flex-wrap gap-2 text-xs">
          <Badge variant="secondary">{counts.PENDING} Pending</Badge>
          {counts.overdue > 0 && (
            <Badge variant="destructive">{counts.overdue} Overdue</Badge>
          )}
          <Badge variant="default">{counts.ON_TIME} On Time</Badge>
          <Badge variant="secondary">{counts.LATE} Late</Badge>
          <Badge variant="destructive">{counts.MISSED} Missed</Badge>
        </div>

        <ActionFeedback state={deleteState} />
      </CardHeader>

      <CardContent className="space-y-4">
        {taskPanel === "edit" && (
          <EditTaskPanel
            task={task}
            settings={settings}
            onClose={() => setTaskPanel("none")}
          />
        )}

        {taskPanel === "extendAll" && (
          <ExtendDeadlinePanel
            taskId={task.id}
            scope="ALL"
            defaultDateInput={task.dueDateInput}
            onClose={() => setTaskPanel("none")}
          />
        )}

        {taskPanel === "addMembers" && (
          <AddAssigneesPanel
            task={task}
            unassignedMembers={unassignedActiveMembers}
            onClose={() => setTaskPanel("none")}
          />
        )}

        <div className="space-y-2">
          <p className="text-sm font-medium">
            Assignments ({task.assignments.length})
          </p>

          {task.assignments.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No members assigned yet.
            </p>
          ) : (
            <div className="space-y-2">
              {task.assignments.map((assignment) => {
                const isPanelOpen =
                  activeAssignmentPanel?.id === assignment.id;
                const canReassign =
                  assignment.status === AssignmentStatus.PENDING &&
                  !assignment.submittedAtLabel;
                const canExtend = !assignment.submittedAtLabel;

                return (
                  <div
                    key={assignment.id}
                    className="space-y-2 rounded-lg border p-3"
                  >
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium">
                            {assignment.userName}
                          </span>
                          {!assignment.userIsActive && (
                            <Badge variant="destructive">Deactivated</Badge>
                          )}
                          <StatusBadge
                            status={assignment.status}
                            isOverdue={assignment.isOverdue}
                          />
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {assignment.userEmail} · Effective Due:{" "}
                          {assignment.effectiveDeadlineLabel}
                          {assignment.isExtended ? " (Extended)" : ""} · On-time
                          cutoff: {assignment.onTimeCutoffLabel} · Missed cutoff:{" "}
                          {assignment.missedCutoffLabel}
                        </p>
                        {assignment.submittedAtLabel && (
                          <p className="text-xs text-muted-foreground">
                            Submitted: {assignment.submittedAtLabel}
                            {assignment.note ? ` · Note: "${assignment.note}"` : ""}
                            {assignment.proofUrl ? (
                              <>
                                {" · "}
                                <a
                                  href={assignment.proofUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="underline"
                                >
                                  Proof Link
                                </a>
                              </>
                            ) : null}
                          </p>
                        )}
                        {assignment.adminNote && (
                          <p className="text-xs text-muted-foreground">
                            Admin note: {assignment.adminNote}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {canReassign && (
                          <Button
                            type="button"
                            size="xs"
                            variant={
                              isPanelOpen &&
                              activeAssignmentPanel?.mode === "reassign"
                                ? "secondary"
                                : "outline"
                            }
                            onClick={() =>
                              setActiveAssignmentPanel(
                                isPanelOpen &&
                                  activeAssignmentPanel?.mode === "reassign"
                                  ? null
                                  : { id: assignment.id, mode: "reassign" }
                              )
                            }
                          >
                            <ArrowRightLeft className="size-3" />
                            Reassign
                          </Button>
                        )}

                        {canExtend && (
                          <Button
                            type="button"
                            size="xs"
                            variant={
                              isPanelOpen &&
                              activeAssignmentPanel?.mode === "extend"
                                ? "secondary"
                                : "outline"
                            }
                            onClick={() =>
                              setActiveAssignmentPanel(
                                isPanelOpen &&
                                  activeAssignmentPanel?.mode === "extend"
                                  ? null
                                  : { id: assignment.id, mode: "extend" }
                              )
                            }
                          >
                            <CalendarClock className="size-3" />
                            Extend
                          </Button>
                        )}

                        <Button
                          type="button"
                          size="xs"
                          variant={
                            isPanelOpen &&
                            activeAssignmentPanel?.mode === "override"
                              ? "secondary"
                              : "outline"
                          }
                          onClick={() =>
                            setActiveAssignmentPanel(
                              isPanelOpen &&
                                activeAssignmentPanel?.mode === "override"
                                ? null
                                : { id: assignment.id, mode: "override" }
                            )
                          }
                        >
                          <ShieldCheck className="size-3" />
                          Override
                        </Button>
                      </div>
                    </div>

                    {isPanelOpen &&
                      activeAssignmentPanel?.mode === "reassign" && (
                        <ReassignPanel
                          assignment={assignment}
                          availableTargets={unassignedActiveMembers}
                          onClose={() => setActiveAssignmentPanel(null)}
                        />
                      )}

                    {isPanelOpen &&
                      activeAssignmentPanel?.mode === "extend" && (
                        <ExtendDeadlinePanel
                          taskId={task.id}
                          scope="ONE"
                          assignment={assignment}
                          defaultDateInput={assignment.effectiveDeadlineInput}
                          onClose={() => setActiveAssignmentPanel(null)}
                        />
                      )}

                    {isPanelOpen &&
                      activeAssignmentPanel?.mode === "override" && (
                        <OverrideStatusPanel
                          assignment={assignment}
                          onClose={() => setActiveAssignmentPanel(null)}
                        />
                      )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

export function TasksAdminManager({
  tasks,
  activeMembers,
  settings,
  defaultDueDateInput,
}: TasksAdminManagerProps) {
  const [showCreate, setShowCreate] = useState(false);
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const task of tasks) {
      set.add(task.category);
    }
    return Array.from(set).sort();
  }, [tasks]);

  const filteredTasks = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return tasks.filter((task) => {
      if (categoryFilter !== "ALL" && task.category !== categoryFilter) {
        return false;
      }
      if (!normalized) return true;
      return (
        task.title.toLowerCase().includes(normalized) ||
        task.description.toLowerCase().includes(normalized) ||
        task.category.toLowerCase().includes(normalized) ||
        task.assignments.some((a) =>
          a.userName.toLowerCase().includes(normalized)
        )
      );
    });
  }, [tasks, query, categoryFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">
          {tasks.length} active {tasks.length === 1 ? "task" : "tasks"} ·{" "}
          {activeMembers.length} active{" "}
          {activeMembers.length === 1 ? "member" : "members"} · Default window:{" "}
          {settings.defaultGraceMinutes}m grace + {settings.lateWindowHours}h late
          window (Asia/Karachi)
        </p>

        <Button type="button" onClick={() => setShowCreate((open) => !open)}>
          <Plus className="size-4" />
          {showCreate ? "Hide Create Form" : "Create Task"}
        </Button>
      </div>

      {showCreate && (
        <CreateTaskCard
          activeMembers={activeMembers}
          settings={settings}
          defaultDueDateInput={defaultDueDateInput}
          onClose={() => setShowCreate(false)}
        />
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative max-w-sm flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search tasks or assignees..."
            className="pl-9"
            aria-label="Search tasks"
          />
        </div>

        <div className="w-full sm:w-52">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by category"
            className={SELECT_CLASSNAME}
          >
            <option value="ALL">All Categories</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>
      </div>

      {filteredTasks.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            {tasks.length === 0
              ? "No tasks created yet. Click Create Task to assign work to your team."
              : "No tasks match your search or category filter."}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {filteredTasks.map((task) => (
            <TaskCard
              key={task.id}
              task={task}
              activeMembers={activeMembers}
              settings={settings}
            />
          ))}
        </div>
      )}
    </div>
  );
}
