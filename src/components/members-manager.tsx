"use client";

import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import { Role } from "@prisma/client";
import {
  CheckCircle2,
  KeyRound,
  Pencil,
  Plus,
  Search,
  ShieldAlert,
  UserCheck,
  UserMinus,
  Users,
  X,
} from "lucide-react";
import {
  createMemberAction,
  resetMemberPasswordAction,
  toggleMemberActiveAction,
  updateMemberAction,
  type MemberActionState,
} from "@/app/actions/members";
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

export type MemberListItem = {
  id: string;
  name: string;
  email: string;
  role: Role;
  isActive: boolean;
  joinedAtLabel: string;
};

type MembersManagerProps = {
  members: MemberListItem[];
  currentAdminId: string;
};

const INITIAL_STATE: MemberActionState = { status: "idle" };

const SELECT_CLASSNAME =
  "flex h-9 w-full min-w-0 rounded-lg border border-input bg-transparent px-3 py-1 text-base shadow-xs transition-[color,box-shadow] outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 md:text-sm dark:bg-input/30";

function ActionFeedback({ state }: { state: MemberActionState }) {
  if (state.status === "idle" || !state.message) {
    return null;
  }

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

function AddMemberCard({ onClose }: { onClose: () => void }) {
  const formRef = useRef<HTMLFormElement>(null);
  const [state, action, pending] = useActionState(
    createMemberAction,
    INITIAL_STATE
  );

  useEffect(() => {
    if (state.status === "success") {
      formRef.current?.reset();
    }
  }, [state]);

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-4">
        <div>
          <CardTitle>Add Member</CardTitle>
          <CardDescription>
            Create a new account with a temporary password. The member can sign
            in and change their password from Profile.
          </CardDescription>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={onClose}
          aria-label="Close add member form"
        >
          <X className="size-4" />
        </Button>
      </CardHeader>
      <CardContent>
        <form ref={formRef} action={action} className="space-y-4">
          <ActionFeedback state={state} />

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="add-name">Full Name</Label>
              <Input
                id="add-name"
                name="name"
                type="text"
                placeholder="Ayesha Khan"
                maxLength={100}
                disabled={pending}
                required
              />
              {state.fieldErrors?.name && (
                <p className="text-xs text-destructive">
                  {state.fieldErrors.name}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="add-email">Email</Label>
              <Input
                id="add-email"
                name="email"
                type="email"
                placeholder="ayesha@example.com"
                maxLength={255}
                disabled={pending}
                required
              />
              {state.fieldErrors?.email && (
                <p className="text-xs text-destructive">
                  {state.fieldErrors.email}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="add-password">Temporary Password</Label>
              <Input
                id="add-password"
                name="temporaryPassword"
                type="password"
                placeholder="At least 8 characters"
                minLength={8}
                maxLength={128}
                autoComplete="new-password"
                disabled={pending}
                required
              />
              {state.fieldErrors?.temporaryPassword && (
                <p className="text-xs text-destructive">
                  {state.fieldErrors.temporaryPassword}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="add-role">Role</Label>
              <select
                id="add-role"
                name="role"
                defaultValue={Role.MEMBER}
                disabled={pending}
                className={SELECT_CLASSNAME}
              >
                <option value={Role.MEMBER}>MEMBER</option>
                <option value={Role.ADMIN}>ADMIN</option>
              </select>
              {state.fieldErrors?.role && (
                <p className="text-xs text-destructive">
                  {state.fieldErrors.role}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" disabled={pending}>
              {pending ? "Creating member..." : "Create Member"}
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

function EditMemberPanel({
  member,
  onClose,
}: {
  member: MemberListItem;
  onClose: () => void;
}) {
  const [state, action, pending] = useActionState(
    updateMemberAction,
    INITIAL_STATE
  );

  return (
    <form
      action={action}
      className="space-y-3 rounded-lg border bg-muted/30 p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium">Edit Member Details</p>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          onClick={onClose}
          aria-label="Close edit form"
        >
          <X className="size-3.5" />
        </Button>
      </div>

      <ActionFeedback state={state} />
      <input type="hidden" name="userId" value={member.id} />

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label htmlFor={`edit-name-${member.id}`}>Name</Label>
          <Input
            id={`edit-name-${member.id}`}
            name="name"
            defaultValue={member.name}
            maxLength={100}
            disabled={pending}
            required
          />
          {state.fieldErrors?.name && (
            <p className="text-xs text-destructive">{state.fieldErrors.name}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={`edit-email-${member.id}`}>Email</Label>
          <Input
            id={`edit-email-${member.id}`}
            name="email"
            type="email"
            defaultValue={member.email}
            maxLength={255}
            disabled={pending}
            required
          />
          {state.fieldErrors?.email && (
            <p className="text-xs text-destructive">
              {state.fieldErrors.email}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={`edit-role-${member.id}`}>Role</Label>
          <select
            id={`edit-role-${member.id}`}
            name="role"
            defaultValue={member.role}
            disabled={pending}
            className={SELECT_CLASSNAME}
          >
            <option value={Role.MEMBER}>MEMBER</option>
            <option value={Role.ADMIN}>ADMIN</option>
          </select>
          {state.fieldErrors?.role && (
            <p className="text-xs text-destructive">{state.fieldErrors.role}</p>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "Saving..." : "Save Changes"}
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

function ResetPasswordPanel({
  member,
  onClose,
}: {
  member: MemberListItem;
  onClose: () => void;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [state, action, pending] = useActionState(
    resetMemberPasswordAction,
    INITIAL_STATE
  );

  useEffect(() => {
    if (state.status === "success") {
      formRef.current?.reset();
    }
  }, [state]);

  return (
    <form
      ref={formRef}
      action={action}
      className="space-y-3 rounded-lg border bg-muted/30 p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-sm font-medium">
            Reset Password for {member.name}
          </p>
          <p className="text-xs text-muted-foreground">
            Sets a new temporary password and signs out all active sessions for
            this user.
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          onClick={onClose}
          aria-label="Close password reset form"
        >
          <X className="size-3.5" />
        </Button>
      </div>

      <ActionFeedback state={state} />
      <input type="hidden" name="userId" value={member.id} />

      <div className="max-w-sm space-y-1.5">
        <Label htmlFor={`reset-pw-${member.id}`}>New Temporary Password</Label>
        <Input
          id={`reset-pw-${member.id}`}
          name="temporaryPassword"
          type="password"
          placeholder="At least 8 characters"
          minLength={8}
          maxLength={128}
          autoComplete="new-password"
          disabled={pending}
          required
        />
        {state.fieldErrors?.temporaryPassword && (
          <p className="text-xs text-destructive">
            {state.fieldErrors.temporaryPassword}
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "Resetting..." : "Set Temporary Password"}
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

function MemberRow({
  member,
  isSelf,
  isLastActiveAdmin,
}: {
  member: MemberListItem;
  isSelf: boolean;
  isLastActiveAdmin: boolean;
}) {
  const [panel, setPanel] = useState<"none" | "edit" | "reset">("none");
  const [toggleState, toggleAction, togglePending] = useActionState(
    toggleMemberActiveAction,
    INITIAL_STATE
  );

  return (
    <div className="space-y-3 rounded-xl border bg-card p-4 shadow-xs">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="truncate font-semibold">{member.name}</span>
            {isSelf && <Badge variant="outline">You</Badge>}
            <Badge variant={member.role === Role.ADMIN ? "default" : "secondary"}>
              {member.role}
            </Badge>
            <Badge variant={member.isActive ? "outline" : "destructive"}>
              {member.isActive ? "Active" : "Deactivated"}
            </Badge>
          </div>
          <p className="truncate text-sm text-muted-foreground">
            {member.email} · Joined {member.joinedAtLabel}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant={panel === "edit" ? "secondary" : "outline"}
            size="sm"
            onClick={() => setPanel(panel === "edit" ? "none" : "edit")}
          >
            <Pencil className="size-3.5" />
            Edit
          </Button>

          <Button
            type="button"
            variant={panel === "reset" ? "secondary" : "outline"}
            size="sm"
            onClick={() => setPanel(panel === "reset" ? "none" : "reset")}
          >
            <KeyRound className="size-3.5" />
            Reset Password
          </Button>

          <form action={toggleAction}>
            <input type="hidden" name="userId" value={member.id} />
            <input
              type="hidden"
              name="nextIsActive"
              value={member.isActive ? "false" : "true"}
            />
            <Button
              type="submit"
              variant={member.isActive ? "destructive" : "outline"}
              size="sm"
              disabled={togglePending || isLastActiveAdmin}
              title={
                isLastActiveAdmin
                  ? "The last active admin cannot be deactivated."
                  : undefined
              }
            >
              {member.isActive ? (
                <>
                  <UserMinus className="size-3.5" />
                  {togglePending ? "Deactivating..." : "Deactivate"}
                </>
              ) : (
                <>
                  <UserCheck className="size-3.5" />
                  {togglePending ? "Reactivating..." : "Reactivate"}
                </>
              )}
            </Button>
          </form>
        </div>
      </div>

      {isLastActiveAdmin && (
        <p className="text-xs text-muted-foreground">
          Protected: at least one active admin must remain in the system.
        </p>
      )}

      <ActionFeedback state={toggleState} />

      {panel === "edit" && (
        <EditMemberPanel member={member} onClose={() => setPanel("none")} />
      )}

      {panel === "reset" && (
        <ResetPasswordPanel member={member} onClose={() => setPanel("none")} />
      )}
    </div>
  );
}

export function MembersManager({
  members,
  currentAdminId,
}: MembersManagerProps) {
  const [showAddForm, setShowAddForm] = useState(false);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "active" | "inactive"
  >("all");

  const activeCount = useMemo(
    () => members.filter((m) => m.isActive).length,
    [members]
  );
  const activeAdminCount = useMemo(
    () => members.filter((m) => m.isActive && m.role === Role.ADMIN).length,
    [members]
  );

  const filteredMembers = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return members.filter((member) => {
      if (statusFilter === "active" && !member.isActive) return false;
      if (statusFilter === "inactive" && member.isActive) return false;
      if (!normalizedQuery) return true;
      return (
        member.name.toLowerCase().includes(normalizedQuery) ||
        member.email.toLowerCase().includes(normalizedQuery) ||
        member.role.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [members, query, statusFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <Users className="size-4" />
          <span>
            {members.length} total · {activeCount} active · {activeAdminCount}{" "}
            active {activeAdminCount === 1 ? "admin" : "admins"}
          </span>
        </div>

        <Button
          type="button"
          onClick={() => setShowAddForm((open) => !open)}
        >
          <Plus className="size-4" />
          {showAddForm ? "Hide Add Form" : "Add Member"}
        </Button>
      </div>

      {showAddForm && (
        <AddMemberCard onClose={() => setShowAddForm(false)} />
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative max-w-sm flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search by name, email, or role..."
            className="pl-9"
            aria-label="Search members"
          />
        </div>

        <div className="flex items-center gap-1">
          {(
            [
              { key: "all", label: "All" },
              { key: "active", label: "Active" },
              { key: "inactive", label: "Deactivated" },
            ] as const
          ).map((option) => (
            <Button
              key={option.key}
              type="button"
              size="sm"
              variant={statusFilter === option.key ? "default" : "outline"}
              onClick={() => setStatusFilter(option.key)}
            >
              {option.label}
            </Button>
          ))}
        </div>
      </div>

      {filteredMembers.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted-foreground">
            No members match your current filter.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {filteredMembers.map((member) => {
            const isLastActiveAdmin =
              member.role === Role.ADMIN &&
              member.isActive &&
              activeAdminCount <= 1;

            return (
              <MemberRow
                key={member.id}
                member={member}
                isSelf={member.id === currentAdminId}
                isLastActiveAdmin={isLastActiveAdmin}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
