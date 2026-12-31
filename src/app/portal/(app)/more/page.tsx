import Link from "next/link";
import { FileCheck, Globe, LifeBuoy, Server, Settings } from "lucide-react";
import { PortalLogoutButton } from "@/components/portal/PortalLogoutButton";
import { PortalButton, PortalCard, PortalHeadline } from "@/components/portal/portal-ui";
import { loadPortalChrome } from "@/lib/portal/chrome";
import { portalInitials } from "@/lib/portal/format";
import { requirePortalPage } from "@/lib/portal/page-data";

export const dynamic = "force-dynamic";

export default async function PortalMorePage() {
  const { session } = await requirePortalPage();
  const chrome = await loadPortalChrome(session.orgId, session.role, session.sub);
  const items = [
    { href: "/portal/files", label: "Files & approvals", detail: chrome.filesBadge ? `${chrome.filesBadge} waiting` : "Approve and download", icon: FileCheck, badge: chrome.filesBadge },
    { href: "/portal/domains", label: "Domains", detail: chrome.domainsBadge ? "One needs renewing" : "Renewals, DNS, and email", icon: Globe, badge: chrome.domainsBadge },
    { href: "/portal/hosting", label: "Hosting", detail: "Sites, SSL, and backups", icon: Server, badge: 0 },
    { href: "/portal/support", label: "Support", detail: chrome.supportBadge ? `${chrome.supportBadge} open request${chrome.supportBadge === 1 ? "" : "s"}` : "Requests and replies", icon: LifeBuoy, badge: chrome.supportBadge },
    { href: "/portal/settings", label: "Settings", detail: "People, emails and security", icon: Settings, badge: 0 },
  ];
  return (
    <div className="portal-page">
      <PortalHeadline title="More" description="Files, domains, hosting, support, and settings." />
      <PortalCard>
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <Link key={item.href} href={item.href} className="portal-need">
              <span className="portal-avatar vyntech"><Icon size={14} /></span>
              <div className="copy">
                <strong>{item.label}</strong>
                <span>{item.detail}</span>
              </div>
              {item.badge ? <span className="portal-nav-badge">{item.badge}</span> : null}
            </Link>
          );
        })}
      </PortalCard>
      <PortalCard title="Your project manager">
        <div className="portal-need">
          <span className="portal-avatar vyntech">{portalInitials(chrome.managerName)}</span>
          <div className="copy">
            <strong>{chrome.managerName}</strong>
            <span>{chrome.managerRole}</span>
          </div>
          <PortalButton href="/portal/support" variant="secondary">Message</PortalButton>
        </div>
      </PortalCard>
      <PortalLogoutButton />
    </div>
  );
}
