import { Plus } from "lucide-react";
import { SupportForm } from "@/components/portal/PortalActions";
import SupportThread from "@/components/portal/SupportThread";
import { PortalCard, PortalHeadline, PortalStatus } from "@/components/portal/portal-ui";
import prisma from "@/lib/prisma";
import { canOpenSupport } from "@/lib/portal/acl";
import { formatPortalDateTime, portalInitials, statusLabel } from "@/lib/portal/format";
import { requirePortalPage } from "@/lib/portal/page-data";

export const dynamic = "force-dynamic";

export default async function PortalSupportPage({
  searchParams,
}: {
  searchParams: { property?: string; seo?: string; request?: string; invoice?: string };
}) {
  const { session, selected } = await requirePortalPage(searchParams.property);
  const requests = await prisma.customerSupportRequest.findMany({
    where: { orgId: session.orgId },
    include: {
      user: { select: { name: true } },
      property: { select: { name: true } },
      messages: { orderBy: { createdAt: "asc" } },
    },
    orderBy: { createdAt: "desc" },
  });
  const selectedRequest = requests.find((item) => item.id === searchParams.request) || requests[0] || null;
  const openCount = requests.filter((item) => item.status !== "closed").length;
  const thread = selectedRequest
    ? selectedRequest.messages.length
      ? selectedRequest.messages
      : [{ id: "original", authorType: "customer", authorName: selectedRequest.user.name, body: selectedRequest.message, createdAt: selectedRequest.createdAt }]
    : [];

  return (
    <div className="portal-page">
      <PortalHeadline
        title="Support"
        description={openCount ? `${openCount} open request${openCount === 1 ? "" : "s"}. We reply within 4 working hours, Monday to Friday.` : "No open requests."}
        actions={canOpenSupport(session.role) ? <a className="portal-btn portal-btn-primary" href="#new-request"><Plus size={16} />New request</a> : null}
      />
      <div className="portal-split">
        <PortalCard title="Your requests" action={<a className="portal-btn portal-btn-ghost" href="/portal/support">View all</a>}>
          {requests.length === 0 ? <p className="portal-empty">No support requests yet.</p> : null}
          {requests.map((item) => (
            <a key={item.id} href={`/portal/support?request=${item.id}`} className="portal-need" style={{ background: selectedRequest?.id === item.id ? "#f4f6f9" : undefined }}>
              <div className="copy">
                <strong>{item.subject}</strong>
                <span>#{item.id.slice(-4)}, updated {formatPortalDateTime(item.updatedAt)}</span>
              </div>
              <PortalStatus tone={item.status === "closed" ? "good" : "info"}>{statusLabel(item.status)}</PortalStatus>
            </a>
          ))}
        </PortalCard>
        <div className="portal-page">
          {selectedRequest ? (
            <PortalCard title={selectedRequest.subject} action={<PortalStatus tone={selectedRequest.status === "closed" ? "good" : "info"}>{statusLabel(selectedRequest.status)}</PortalStatus>}>
              <div className="portal-grid-4">
                <div><p className="portal-muted">Project</p><p>{selectedRequest.property?.name || "Account"}</p></div>
                <div><p className="portal-muted">Handled by</p><p>VynTech Solutions</p></div>
                <div><p className="portal-muted">Opened</p><p>{formatPortalDateTime(selectedRequest.createdAt)}</p></div>
                <div><p className="portal-muted">Priority</p><p>{selectedRequest.priority}</p></div>
              </div>
              <div className="portal-thread" style={{ marginTop: 16 }}>
                {thread.map((item) => (
                  <div key={item.id} className="portal-msg">
                    <span className={`portal-avatar ${item.authorType === "staff" ? "vyntech" : "client"}`}>{portalInitials(item.authorName)}</span>
                    <div>
                      <strong>{item.authorName}</strong>
                      <span className="portal-muted"> · {formatPortalDateTime(item.createdAt)}</span>
                      <p>{item.body}</p>
                    </div>
                  </div>
                ))}
              </div>
              <SupportThread requestId={selectedRequest.id} closed={selectedRequest.status === "closed"} canReply={canOpenSupport(session.role)} />
            </PortalCard>
          ) : (
            <PortalCard title="Request"><p className="portal-empty">Open a request to start a conversation with VynTech.</p></PortalCard>
          )}
          <div id="new-request">
            <PortalCard title="New request">
              {canOpenSupport(session.role) ? (
                <SupportForm
                  propertyId={selected?.id || null}
                  defaultSubject={searchParams.invoice ? `Invoice question: ${searchParams.invoice}` : searchParams.seo ? `SEO question: ${searchParams.seo}` : ""}
                  defaultMessage={searchParams.invoice ? `I have a question about invoice ${searchParams.invoice}.` : searchParams.seo ? `I have a question about SEO month/report ${searchParams.seo}.` : ""}
                />
              ) : (
                <p className="portal-empty">Your role can view requests. Ask the account owner to open a new request.</p>
              )}
            </PortalCard>
          </div>
        </div>
      </div>
    </div>
  );
}
