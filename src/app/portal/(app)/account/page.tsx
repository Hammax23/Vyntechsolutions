import { DisableUserButton, InviteUserForm } from "@/components/portal/PortalActions";
import { PortalCard, PortalRow } from "@/components/portal/PortalCard";
import prisma from "@/lib/prisma";
import { canManageUsers } from "@/lib/portal/acl";
import { formatPortalDate, roleLabel, statusLabel } from "@/lib/portal/format";
import { requirePortalPage } from "@/lib/portal/page-data";

export const dynamic = "force-dynamic";

export default async function PortalAccountPage() {
  const { session, org } = await requirePortalPage();
  const users = await prisma.customerUser.findMany({
    where: { orgId: session.orgId },
    orderBy: { createdAt: "asc" },
  });
  const receipts = await prisma.customerHandoverAsset.findMany({
    where: { kind: "receipt", property: { orgId: session.orgId } },
    include: { property: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
  });
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold text-slate-900">Account</h1>
      <PortalCard title="Account">
        <PortalRow label="Company" value={org?.name || ""} />
        <PortalRow label="Signed in as" value={session.email} />
        <PortalRow label="Role" value={roleLabel(session.role)} />
      </PortalCard>
      <PortalCard title="Users">
        {users.map((user) => (
          <div key={user.id} className="border-b border-slate-100 py-2">
            <PortalRow label={`${user.name} · ${user.email}`} value={`${roleLabel(user.role)} · ${statusLabel(user.status)}`} />
            {canManageUsers(session.role) && user.role !== "owner" && user.status !== "disabled" ? (
              <DisableUserButton userId={user.id} />
            ) : null}
          </div>
        ))}
        {canManageUsers(session.role) ? <InviteUserForm /> : null}
      </PortalCard>
      <PortalCard title="Handover receipts">
        {receipts.length === 0 ? <p>No ownership receipt is ready yet.</p> : null}
        {receipts.map((receipt) => (
          <PortalRow
            key={receipt.id}
            label={`${receipt.property.name} · ${receipt.fileName}`}
            value={formatPortalDate(receipt.createdAt)}
          />
        ))}
        {receipts.length > 0 ? <p>Open Files to download a receipt after ownership unlock.</p> : null}
      </PortalCard>
    </div>
  );
}
