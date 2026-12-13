import { requireAdminPage } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { formatKarachiDate } from "@/lib/time";
import {
  MembersManager,
  type MemberListItem,
} from "@/components/members-manager";

export default async function AdminMembersPage() {
  const admin = await requireAdminPage();
  if (!admin) {
    return null;
  }

  const users = await prisma.user.findMany({
    orderBy: [{ isActive: "desc" }, { role: "asc" }, { createdAt: "asc" }],
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      isActive: true,
      createdAt: true,
    },
  });

  const members: MemberListItem[] = users.map((user) => ({
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    isActive: user.isActive,
    joinedAtLabel: formatKarachiDate(user.createdAt),
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Member Management</h1>
        <p className="text-sm text-muted-foreground">
          Add team members, update roles, reset temporary passwords, and
          deactivate accounts without losing task or penalty history.
        </p>
      </div>

      <MembersManager members={members} currentAdminId={admin.id} />
    </div>
  );
}
