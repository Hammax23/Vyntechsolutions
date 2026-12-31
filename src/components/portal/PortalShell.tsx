"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  Bell,
  ChevronDown,
  FileCheck,
  FolderKanban,
  Globe,
  House,
  LifeBuoy,
  MoreHorizontal,
  Receipt,
  Search,
  Server,
  Settings,
  TrendingUp,
} from "lucide-react";
import { canViewBilling } from "@/lib/portal/acl";
import { portalInitials } from "@/lib/portal/format";
import type { PortalChrome } from "@/lib/portal/chrome";
import type { CustomerRole } from "@/lib/portal/session";

const PAGE_LABELS: Record<string, string> = {
  "/portal": "Overview",
  "/portal/projects": "Projects",
  "/portal/files": "Files & approvals",
  "/portal/seo": "SEO",
  "/portal/domains": "Domains",
  "/portal/hosting": "Hosting",
  "/portal/billing": "Billing",
  "/portal/support": "Support",
  "/portal/settings": "Settings",
  "/portal/more": "More",
};

export default function PortalShell({
  name,
  orgName,
  role,
  sessionExpiresAt,
  chrome,
  setupTwoStep = false,
  children,
}: {
  name: string;
  orgName: string;
  role: CustomerRole;
  sessionExpiresAt: number;
  chrome: PortalChrome;
  setupTwoStep?: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [sessionWarning, setSessionWarning] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [noticeOpen, setNoticeOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [readIds, setReadIds] = useState<string[]>([]);
  const showBilling = canViewBilling(role);

  useEffect(() => {
    const warnAt = sessionExpiresAt * 1000 - 5 * 60 * 1000;
    const delay = Math.max(warnAt - Date.now(), 0);
    const timer = window.setTimeout(() => setSessionWarning(true), delay);
    return () => window.clearTimeout(timer);
  }, [sessionExpiresAt]);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem("portal-notice-read");
      if (stored) setReadIds(JSON.parse(stored) as string[]);
    } catch {
      setReadIds([]);
    }
  }, []);

  const unreadNotices = chrome.notices.filter((item) => !readIds.includes(item.id));

  const links = useMemo(() => {
    return [
      { href: "/portal", label: "Overview", icon: House, match: "/portal" },
      { href: "/portal/projects", label: "Projects", icon: FolderKanban, match: "/portal/projects" },
      { href: "/portal/files", label: "Files & approvals", icon: FileCheck, match: "/portal/files", badge: chrome.filesBadge },
      { href: "/portal/seo", label: "SEO", icon: TrendingUp, match: "/portal/seo" },
      { href: "/portal/domains", label: "Domains", icon: Globe, match: "/portal/domains", badge: chrome.domainsBadge },
      { href: "/portal/hosting", label: "Hosting", icon: Server, match: "/portal/hosting" },
      ...(showBilling ? [{ href: "/portal/billing", label: "Billing", icon: Receipt, match: "/portal/billing", badge: chrome.billingBadge }] : []),
      { href: "/portal/support", label: "Support", icon: LifeBuoy, match: "/portal/support" },
      { href: "/portal/settings", label: "Settings", icon: Settings, match: "/portal/settings" },
    ];
  }, [chrome.billingBadge, chrome.domainsBadge, chrome.filesBadge, showBilling]);

  const pageLabel = chrome.crumbs[pathname] || PAGE_LABELS[pathname] || "Overview";

  const trimmedQuery = query.trim();
  const results = trimmedQuery
    ? chrome.searchItems.filter((item) => item.label.toLowerCase().includes(trimmedQuery.toLowerCase())).slice(0, 8)
    : [];

  async function logout() {
    await fetch("/api/portal/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "logout" }),
    });
    router.push("/portal/login");
    router.refresh();
  }

  function isActive(match: string) {
    if (match === "/portal") return pathname === "/portal";
    return pathname === match || pathname.startsWith(`${match}/`);
  }

  const moreActive = ["/portal/files", "/portal/domains", "/portal/hosting", "/portal/support", "/portal/settings", "/portal/more"].some(
    (path) => pathname === path || pathname.startsWith(`${path}/`)
  );

  return (
    <div className={`portal-root${chrome.appearance === "dark" ? " is-dark" : ""}`}>
      <div className="portal-mobile-bar">
        <div className="portal-brand" style={{ padding: 0, height: "auto" }}>
          <Image src="/logo.png" alt="" width={24} height={24} className="portal-brand-mark" />
          <span className="portal-brand-word">vyntech</span>
        </div>
        <span style={{ fontSize: 13 }}>{portalInitials(name)}</span>
      </div>
      <div className="portal-shell">
        <aside className="portal-sidebar">
          <Link href="/portal" className="portal-brand">
            <Image src="/logo.png" alt="VynTech" width={28} height={28} className="portal-brand-mark" />
            <span className="portal-brand-word">vyntech</span>
          </Link>
          <nav className="portal-nav" aria-label="Client portal">
            {links.map((item) => {
              const Icon = item.icon;
              return (
                <Link key={item.href} href={item.href} className={`portal-nav-item${isActive(item.match) ? " is-active" : ""}`}>
                  <Icon />
                  <span>{item.label}</span>
                  {item.badge ? <span className="portal-nav-badge">{item.badge}</span> : null}
                </Link>
              );
            })}
          </nav>
          <div className="portal-manager">
            <span className="portal-avatar vyntech">{portalInitials(chrome.managerName)}</span>
            <div>
              <p className="name">{chrome.managerName}</p>
              <p className="role">{chrome.managerRole}</p>
            </div>
          </div>
        </aside>
        <div className="portal-main">
          <header className="portal-topbar">
            <div className="portal-crumb">
              <span>{orgName}</span>
              <span>›</span>
              <strong>{pageLabel}</strong>
            </div>
            <div className="portal-top-actions">
              <label className="portal-search">
                <Search size={16} />
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search projects, invoices, files"
                  aria-label="Search projects, invoices, files"
                />
              </label>
              <div style={{ position: "relative" }}>
                <button type="button" className="portal-icon-btn" aria-label="Notifications" onClick={() => setNoticeOpen((value) => !value)}>
                  <Bell size={18} />
                  {unreadNotices.length > 0 ? <span className="portal-dot" /> : null}
                </button>
                {noticeOpen ? (
                  <div className="portal-notice-panel">
                    <div className="portal-card-head">
                      <h2>Notifications</h2>
                      <button type="button" className="portal-btn portal-btn-ghost" onClick={() => setNoticeOpen(false)}>Close</button>
                    </div>
                    {chrome.notices.length === 0 ? <p className="portal-muted">No items need you right now.</p> : null}
                    {chrome.notices.map((item) => (
                      <Link key={item.id} href={item.href} className="portal-need" onClick={() => setNoticeOpen(false)}>
                        <div className="copy">
                          <strong>{item.title}</strong>
                          <span>{item.detail}</span>
                        </div>
                        <span className="portal-muted">{item.when}</span>
                        {!readIds.includes(item.id) ? <span className="portal-dot" /> : null}
                      </Link>
                    ))}
                    <div className="portal-actions" style={{ marginTop: 12, justifyContent: "space-between" }}>
                      <button
                        type="button"
                        className="portal-btn portal-btn-ghost"
                        onClick={() => {
                          const ids = chrome.notices.map((item) => item.id);
                          setReadIds(ids);
                          window.localStorage.setItem("portal-notice-read", JSON.stringify(ids));
                        }}
                      >
                        Mark all as read
                      </button>
                      <Link href="/portal/settings" className="portal-btn portal-btn-ghost" onClick={() => setNoticeOpen(false)}>Email settings</Link>
                    </div>
                  </div>
                ) : null}
              </div>
              <div style={{ position: "relative" }}>
                <button type="button" className="portal-user" onClick={() => setMenuOpen((value) => !value)}>
                  <span className="portal-avatar client">{portalInitials(name)}</span>
                  <span>{name}</span>
                  <ChevronDown size={14} />
                </button>
                {menuOpen ? (
                  <div className="portal-menu">
                    <Link href="/portal/settings" onClick={() => setMenuOpen(false)}>Settings</Link>
                    <button type="button" onClick={() => void logout()}>Sign out</button>
                  </div>
                ) : null}
              </div>
            </div>
          </header>
          {trimmedQuery ? (
            <div className="portal-card" style={{ margin: "12px 24px 0" }}>
              {results.length === 0 ? <p className="portal-empty">No matching projects, invoices, or files.</p> : null}
              {results.map((item) => (
                <Link key={`${item.group}-${item.id}`} href={item.href} className="portal-need" onClick={() => setQuery("")}>
                  <div className="copy">
                    <strong>{item.label}</strong>
                    <span>{item.group}</span>
                  </div>
                </Link>
              ))}
            </div>
          ) : null}
          {setupTwoStep ? (
            <p className="portal-session">
              Two-step sign in is required for this account. <Link href="/portal/settings">Set it up in Settings</Link>.
            </p>
          ) : null}
          {sessionWarning ? (
            <p className="portal-session">Your session will end soon. Save any unfinished work, then sign in again if needed.</p>
          ) : null}
          <main id="portal-main" className="portal-content">{children}</main>
        </div>
      </div>
      <nav className={`portal-mobile-nav${showBilling ? " has-billing" : ""}`} aria-label="Client portal mobile">
        <Link href="/portal" className={pathname === "/portal" ? "is-active" : ""}><House size={18} />Overview</Link>
        <Link href="/portal/projects" className={pathname.startsWith("/portal/projects") ? "is-active" : ""}><FolderKanban size={18} />Projects</Link>
        <Link href="/portal/seo" className={pathname.startsWith("/portal/seo") ? "is-active" : ""}><TrendingUp size={18} />SEO</Link>
        {showBilling ? <Link href="/portal/billing" className={pathname.startsWith("/portal/billing") ? "is-active" : ""}><Receipt size={18} />Billing</Link> : null}
        <Link href="/portal/more" className={moreActive ? "is-active" : ""}><MoreHorizontal size={18} />More</Link>
      </nav>
    </div>
  );
}
