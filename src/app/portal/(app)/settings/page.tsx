import { Plus } from "lucide-react";
import { DisableUserButton, InviteUserForm, RestoreUserButton } from "@/components/portal/PortalActions";
import { AppearanceToggle, CompanyDetailsForm, EditUserButton, EmailPrefToggles, SecurityPanel } from "@/components/portal/PortalSettingsForms";
import { PortalCard, PortalHeadline } from "@/components/portal/portal-ui";
import prisma from "@/lib/prisma";
import { canManageUsers } from "@/lib/portal/acl";
import { formatPortalDate, portalInitials, roleLabel, statusLabel } from "@/lib/portal/format";
import { requirePortalPage } from "@/lib/portal/page-data";
import { parseEmailPrefs } from "@/lib/portal/prefs";

export const dynamic = "force-dynamic";

function canSee(role: string) {
  if (role === "owner") return "Everything";
  if (role === "billing") return "Invoices and payment";
  if (role === "technical") return "Projects, files, and SEO";
  return "Projects, files, SEO, and billing";
}

export default async function PortalSettingsPage({ searchParams }: { searchParams: { setup?: string } }) {
  const { session, org } = await requirePortalPage();
  const [users, me] = await Promise.all([
    prisma.customerUser.findMany({
      where: { orgId: session.orgId },
      orderBy: { createdAt: "asc" },
    }),
    prisma.customerUser.findUnique({ where: { id: session.sub } }),
  ]);

  return (
    <div className="portal-page">
      {searchParams.setup === "two-step" || (org?.requireTwoStep && !me?.totpEnabled && !me?.twoStepEmail) ? (
        <div className="portal-alert">
          <div>
            <strong>Set up two-step sign in</strong>
            <p className="portal-muted">This account requires a code from an authenticator app or email before people can use the portal.</p>
          </div>
        </div>
      ) : null}
      <PortalHeadline
        title="Settings"
        description="Who can use this portal, what we email you about, and how you sign in."
        actions={canManageUsers(session.role) ? <a className="portal-btn portal-btn-primary" href="#invite"><Plus size={16} />Invite someone</a> : null}
      />

      <PortalCard title={`People at ${org?.name || "this account"}`} action={<span className="portal-muted">{users.length} seats used</span>}>
        <table className="portal-table">
          <thead><tr><th>Name</th><th>Role</th><th>Can see</th><th>Last active</th><th /></tr></thead>
          <tbody>
            {users.map((user) => (
              <tr key={user.id}>
                <td>
                  <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                    <span className="portal-avatar client">{portalInitials(user.name)}</span>
                    <div>
                      <div className="name">{user.name}</div>
                      <div className="sub">{user.email}</div>
                    </div>
                  </div>
                </td>
                <td>{roleLabel(user.role)}</td>
                <td>{canSee(user.role)}</td>
                <td>{user.lastLoginAt ? formatPortalDate(user.lastLoginAt) : statusLabel(user.status)}</td>
                <td>
                  {canManageUsers(session.role) && user.role !== "owner" ? <EditUserButton userId={user.id} name={user.name} role={user.role} /> : null}
                  {canManageUsers(session.role) && user.role !== "owner" && user.status !== "disabled" ? <DisableUserButton userId={user.id} /> : null}
                  {canManageUsers(session.role) && user.role !== "owner" && user.status === "disabled" ? <RestoreUserButton userId={user.id} /> : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </PortalCard>

      <div className="portal-grid-equal">
        <PortalCard title="Email me when">
          <EmailPrefToggles initial={parseEmailPrefs(me?.emailPrefs)} />
        </PortalCard>
        <PortalCard title="Security">
          <SecurityPanel
            totpEnabled={Boolean(me?.totpEnabled)}
            twoStepEmail={Boolean(me?.twoStepEmail)}
            requireTwoStep={Boolean(org && "requireTwoStep" in org ? org.requireTwoStep : false)}
            canRequire={canManageUsers(session.role)}
            passwordChangedAt={me?.passwordChangedAt ? formatPortalDate(me.passwordChangedAt) : "Not recorded"}
          />
          <AppearanceToggle initial={me?.appearance === "dark" ? "dark" : "light"} />
        </PortalCard>
      </div>

      <PortalCard title="Company details" action={<span className="portal-muted">Used on your invoices and contracts</span>}>
        <CompanyDetailsForm
          name={org?.name || ""}
          billingEmail={org?.billingEmail || ""}
          billingPhone={org?.billingPhone || ""}
          billingAddress={org && "billingAddress" in org ? org.billingAddress || "" : ""}
          canEdit={canManageUsers(session.role)}
        />
      </PortalCard>

      {canManageUsers(session.role) ? (
        <div id="invite">
          <PortalCard title="Invite someone">
            <InviteUserForm />
          </PortalCard>
        </div>
      ) : null}
    </div>
  );
}
