import Link from "next/link";
import { Plus } from "lucide-react";
import PortalDialog from "@/components/portal/PortalDialog";
import { PortalButton, PortalCard, PortalHeadline, PortalStatus } from "@/components/portal/portal-ui";
import { canOpenSupport, canViewBilling } from "@/lib/portal/acl";
import { loadPortalDashboard } from "@/lib/portal/dashboard";
import { formatCad, formatPortalDate, isSeoService, portalInitials, serviceLabel } from "@/lib/portal/format";
import { requirePortalPage } from "@/lib/portal/page-data";
import prisma from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function PortalProjectsPage({ searchParams }: { searchParams: { property?: string } }) {
  const { session } = await requirePortalPage(searchParams.property);
  const dashboard = await loadPortalDashboard(session.orgId);
  const active = dashboard.projects.filter((item) => item.stage.status !== "completed" && item.stage.status !== "ended");
  const completed = dashboard.projects.filter((item) => item.stage.status === "completed" || item.stage.status === "ended");
  const showBilling = canViewBilling(session.role);
  const requests = await prisma.customerSupportRequest.findMany({
    where: { orgId: session.orgId, OR: [{ subject: { contains: "Project", mode: "insensitive" } }, { subject: { contains: "estimate", mode: "insensitive" } }] },
    orderBy: { createdAt: "desc" },
    take: 6,
  });
  const leads = await prisma.seoEngagement.findMany({
    where: { orgId: session.orgId },
    include: { teamLead: { select: { name: true } }, property: { select: { id: true } } },
  });
  const leadByProperty = new Map(leads.map((item) => [item.property.id, item.teamLead.name]));

  return (
    <div className="portal-page">
      <PortalHeadline
        title="Projects"
        description={`${active.length} active, ${completed.length} completed.`}
        actions={canOpenSupport(session.role) ? (
          <PortalDialog
            title="Request a project"
            description="Tell VynTech what you want to build. The team will reply in Support."
            subject="Project request"
            trigger={<button className="portal-btn portal-btn-primary" type="button"><Plus size={16} />Request a project</button>}
            submitLabel="Send request"
          />
        ) : null}
      />

      <PortalCard>
        {active.length === 0 ? <p className="portal-empty">No active projects are attached yet.</p> : (
          <table className="portal-table">
            <thead>
              <tr>
                <th>Project</th>
                <th>Progress</th>
                <th>Next milestone</th>
                <th>Launch</th>
                {showBilling ? <th>Invoiced</th> : null}
                <th>Lead</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {active.map((project) => {
                const href = isSeoService(project.serviceType) ? `/portal/seo?property=${project.id}` : `/portal/projects/${project.id}`;
                const progress = project.stage.progress ?? 0;
                const current = project.stage.steps.find((step) => step.state === "current");
                const lead = leadByProperty.get(project.id) || "VynTech";
                return (
                  <tr key={project.id}>
                    <td>
                      <Link href={href}>
                        <div className="name">{project.name}</div>
                        <div className="sub">{serviceLabel(project.serviceType)}</div>
                      </Link>
                    </td>
                    <td style={{ minWidth: 140 }}>
                      <div className="portal-progress"><span style={{ width: `${progress}%` }} /></div>
                      <div className="sub">{project.stage.progress == null ? "Pending" : `${progress}%`}</div>
                    </td>
                    <td>
                      <div className="name">{current?.label || project.stage.label}</div>
                      <div className="sub">{current?.note || project.stage.note}</div>
                    </td>
                    <td>{formatPortalDate(project.deadline)}</td>
                    {showBilling ? <td>{project.budget > 0 ? formatCad(project.budget) : project.paymentDetail}</td> : null}
                    <td><span className="portal-avatar vyntech" title={lead}>{portalInitials(lead)}</span></td>
                    <td>
                      <PortalStatus tone={project.stage.status === "on_hold" || project.stage.status === "paused" ? "warn" : "good"}>
                        {project.stage.status === "on_hold" || project.stage.status === "paused" ? "Needs you" : "On track"}
                      </PortalStatus>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </PortalCard>

      <div className="portal-grid-equal">
        <PortalCard title="Completed" action={<PortalButton href="/portal/files" variant="ghost">View files</PortalButton>}>
          {completed.length === 0 ? <p className="portal-empty">No completed projects yet.</p> : (
            <table className="portal-table">
              <thead><tr><th>Project</th><th>Completed</th></tr></thead>
              <tbody>
                {completed.map((project) => (
                  <tr key={project.id}>
                    <td>
                      <div className="name">{project.name}</div>
                      <div className="sub">{serviceLabel(project.serviceType)}</div>
                    </td>
                    <td>{project.stage.label}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </PortalCard>
        <PortalCard title="Requests" action={<PortalButton href="/portal/support" variant="ghost">New request</PortalButton>}>
          {requests.length === 0 ? <p className="portal-empty">Project requests and estimates appear here after you send them.</p> : null}
          {requests.map((item) => (
            <Link key={item.id} href={`/portal/support?request=${item.id}`} className="portal-need">
              <div className="copy">
                <strong>{item.subject}</strong>
                <span>{formatPortalDate(item.updatedAt)}</span>
              </div>
              <PortalStatus tone={item.status === "closed" ? "good" : "info"}>{item.status.replace("_", " ")}</PortalStatus>
            </Link>
          ))}
        </PortalCard>
      </div>
    </div>
  );
}
