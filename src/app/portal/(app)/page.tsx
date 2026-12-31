import Link from "next/link";
import { Eye, Globe, PenLine, Receipt } from "lucide-react";
import { PortalButton, PortalCard, PortalHeadline, PortalStatus } from "@/components/portal/portal-ui";
import { canViewBilling } from "@/lib/portal/acl";
import { loadPortalDashboard } from "@/lib/portal/dashboard";
import { daysUntil, formatCad, formatPortalDate, formatPortalDateTime, formatPortalHeadlineDate, isSeoService, portalInitials, serviceLabel } from "@/lib/portal/format";
import { requirePortalPage } from "@/lib/portal/page-data";
import { loadPortalSeo } from "@/lib/seo/items";
import prisma from "@/lib/prisma";

export const dynamic = "force-dynamic";

function monthWindow(now = new Date()) {
  const months = [];
  for (let offset = -4; offset <= 5; offset += 1) {
    const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1));
    months.push(date);
  }
  return months;
}

function barPosition(start: Date | null, end: Date | null, windowStart: number, windowEnd: number) {
  const from = (start || new Date(windowStart)).getTime();
  const to = (end || new Date(windowEnd)).getTime();
  const left = Math.min(92, Math.max(0, ((from - windowStart) / (windowEnd - windowStart)) * 100));
  const right = Math.min(100, Math.max(left + 6, ((to - windowStart) / (windowEnd - windowStart)) * 100));
  return { left, width: Math.max(6, right - left) };
}

export default async function PortalHomePage({ searchParams }: { searchParams: { property?: string } }) {
  const { session, org, properties } = await requirePortalPage(searchParams.property);
  const dashboard = await loadPortalDashboard(session.orgId);
  const showBilling = canViewBilling(session.role);
  const reviews = await prisma.seoReviewRequest.findMany({
    where: { status: "published", engagement: { orgId: session.orgId } },
    include: { engagement: { select: { property: { select: { name: true, id: true } } } } },
    take: 4,
  });
  const seoProperties = properties.filter((item) => isSeoService(item.serviceType));
  const seoCards = await Promise.all(seoProperties.map(async (property) => ({ property, seo: await loadPortalSeo(org!.id, property.id) })));
  const unpaid = dashboard.invoices.filter((item) => item.status !== "paid");
  const months = monthWindow();
  const start = months[0].getTime();
  const end = new Date(Date.UTC(months[months.length - 1].getUTCFullYear(), months[months.length - 1].getUTCMonth() + 1, 1)).getTime();
  const todayPct = Math.min(100, Math.max(0, ((Date.now() - start) / (end - start)) * 100));
  const downSites = properties.filter((item) => item.serviceSuspended);
  const users = await prisma.customerUser.count({ where: { orgId: session.orgId } });
  const currentUser = await prisma.customerUser.findUnique({
    where: { id: session.sub },
    select: { totpEnabled: true, twoStepEmail: true },
  });
  const needs = [
    ...reviews.map((review) => ({
      id: review.id,
      icon: "review" as const,
      title: `Review ${review.engagement.property.name}`,
      detail: review.proposedChange,
      href: `/portal/files?property=${review.engagement.property.id}`,
      action: "Review",
    })),
    ...(showBilling && unpaid.length
      ? [{
          id: "pay",
          icon: "pay" as const,
          title: `Pay ${unpaid.length} open invoice${unpaid.length === 1 ? "" : "s"}`,
          detail: `${formatCad(dashboard.outstandingBalance)} outstanding. The first is due ${formatPortalDate(dashboard.nextInvoiceDueAt)}.`,
          href: "/portal/billing",
          action: "Pay",
        }]
      : []),
    ...properties
      .filter((item) => {
        const days = daysUntil(item.domainExpiry);
        return item.domainName && days !== null && days <= 30;
      })
      .map((item) => ({
        id: `domain-${item.id}`,
        icon: "domain" as const,
        title: `Renew ${item.domainName}`,
        detail: `Expires ${formatPortalDate(item.domainExpiry)}.`,
        href: `/portal/domains?property=${item.id}`,
        action: "Renew",
      })),
  ];
  const latestKpis = seoCards.flatMap(({ seo }) => {
    const snapshot = seo?.reports[0]?.kpiSnapshot;
    return Array.isArray(snapshot) ? snapshot as Array<{ label: string; value: string }> : [];
  });
  const visitSeries = seoCards[0]?.seo?.reports
    .slice()
    .reverse()
    .map((report) => {
      const snapshot = Array.isArray(report.kpiSnapshot) ? report.kpiSnapshot as Array<{ label: string; value: string }> : [];
      const visits = snapshot.find((item) => /visit|click|organic/i.test(item.label));
      return { month: report.month, value: Number(String(visits?.value || "").replace(/[^\d.]/g, "")) || 0 };
    }) || [];
  const maxVisit = Math.max(1, ...visitSeries.map((item) => item.value));
  const contracted = dashboard.projects.reduce((sum, item) => sum + item.budget, 0);
  const invoiced = dashboard.invoices.reduce((sum, item) => sum + item.total, 0);
  const activity = [
    ...seoCards.flatMap(({ property, seo }) => (seo?.progressNotes || []).slice(0, 2).map((note) => ({
      id: note.id,
      name: "VynTech",
      text: note.body,
      project: property.name,
      when: formatPortalDateTime(note.publishedAt),
    }))),
    ...dashboard.invoices.slice(0, 2).map((invoice) => ({
      id: invoice.id,
      name: "VynTech",
      text: `Invoice ${invoice.invoiceNumber} is ${invoice.status}`,
      project: invoice.projectTitle || "Billing",
      when: formatPortalDate(invoice.issueDate),
    })),
  ].slice(0, 4);

  if (dashboard.projects.length === 0) {
    const steps = [
      { done: false, title: "Sign the services agreement", detail: "Ask VynTech if the agreement is ready for you.", href: "/portal/support", action: "Ask" },
      { done: dashboard.invoices.length > 0, title: "Add a payment method", detail: "Card, Interac or bank transfer. Nothing is charged until an invoice is issued.", href: "/portal/billing", action: "See billing" },
      { done: Boolean(currentUser?.totpEnabled || currentUser?.twoStepEmail), title: "Turn on two-step sign in", detail: "Takes about a minute with an authenticator app or email code.", href: "/portal/settings", action: "Set up" },
      { done: users > 1, title: "Invite your team", detail: "Approvers, billing and anyone who should follow along.", href: "/portal/settings", action: "Invite" },
    ];
    const doneCount = steps.filter((item) => item.done).length;
    return (
      <div className="portal-page">
        <PortalHeadline
          title={`Welcome, ${session.name.split(" ")[0]}. ${steps.length - doneCount} steps to get going.`}
          description="Your first project appears here after kick-off, with its milestones and dates."
        />
        <PortalCard title="Before the kick-off call" action={<span className="portal-muted">{doneCount} of {steps.length} done</span>}>
          <div className="portal-progress" style={{ marginBottom: 12 }}><span style={{ width: `${(doneCount / steps.length) * 100}%` }} /></div>
          {steps.map((step) => (
            <div key={step.title} className="portal-check">
              <span className="portal-avatar vyntech">{step.done ? "✓" : ""}</span>
              <div className="copy" style={{ flex: 1 }}>
                <strong>{step.title}</strong>
                <p className="portal-muted">{step.detail}</p>
              </div>
              {!step.done ? <PortalButton href={step.href} variant="secondary">{step.action}</PortalButton> : null}
            </div>
          ))}
        </PortalCard>
        <div className="portal-grid-equal">
          <PortalCard title="Projects"><p className="portal-empty">Your first project appears here after the kick-off call, with its milestones and dates.</p><PortalButton href="/portal/projects" variant="ghost">Read how projects work</PortalButton></PortalCard>
          <PortalCard title="Billing"><p className="portal-empty">No invoices yet. The first one arrives when your first milestone is delivered.</p><PortalButton href="/portal/billing" variant="ghost">See payment options</PortalButton></PortalCard>
          <PortalCard title="SEO"><p className="portal-empty">SEO is not part of your plan until VynTech attaches the service.</p><PortalButton href="/portal/seo" variant="ghost">Look at SEO</PortalButton></PortalCard>
        </div>
      </div>
    );
  }

  const nextLaunch = dashboard.projects
    .filter((item) => item.deadline)
    .sort((a, b) => (a.deadline?.getTime() || 0) - (b.deadline?.getTime() || 0))[0];
  const launchDays = nextLaunch ? daysUntil(nextLaunch.deadline) : null;
  const headline = needs.length
    ? `${needs.length} thing${needs.length === 1 ? "" : "s"} need${needs.length === 1 ? "s" : ""} you.`
    : launchDays !== null && launchDays >= 0
      ? `${nextLaunch?.name} launches in ${launchDays} day${launchDays === 1 ? "" : "s"}.`
      : "Your projects are ready to review.";

  return (
    <div className="portal-page">
      {downSites.length > 0 ? (
        <div className="portal-alert">
          <div>
            <strong>{downSites[0].name} is marked suspended</strong>
            <p className="portal-muted">VynTech recorded this site as suspended. Contact support if you need it restored.</p>
          </div>
          <PortalButton href="/portal/support" variant="secondary">Message the team</PortalButton>
        </div>
      ) : null}
      <PortalHeadline
        title={headline}
        description={`${formatPortalHeadlineDate()}. ${dashboard.projects.length} project${dashboard.projects.length === 1 ? "" : "s"} on this account.`}
      />

      <div className="portal-overview-stack">
      <div className="portal-overview-needs-wrap">
        <PortalCard title="Needs you" action={<span className="portal-muted">{needs.length} item{needs.length === 1 ? "" : "s"}</span>}>
          <div className="portal-overview-needs">
            {needs.length === 0 ? <p className="portal-empty">Nothing is waiting on you right now.</p> : null}
            {needs.map((item) => (
              <div key={item.id} className="portal-need">
                <span className="portal-avatar vyntech">
                  {item.icon === "review" ? <Eye size={14} /> : item.icon === "pay" ? <Receipt size={14} /> : item.icon === "domain" ? <Globe size={14} /> : <PenLine size={14} />}
                </span>
                <div className="copy">
                  <strong>{item.title}</strong>
                  <span>{item.detail}</span>
                </div>
                <PortalButton href={item.href} variant={item.action === "Review" ? "primary" : "secondary"}>{item.action}</PortalButton>
              </div>
            ))}
          </div>
        </PortalCard>
      </div>
      <PortalCard title="Delivery timeline" action={<PortalButton href="/portal/projects" variant="ghost">All projects</PortalButton>}>
        <div className="portal-mobile-projects">
          {dashboard.projects.map((project) => {
            const progress = Math.min(100, Math.max(4, project.stage.progress ?? 8));
            return (
              <Link key={project.id} href={isSeoService(project.serviceType) ? `/portal/seo?property=${project.id}` : `/portal/projects/${project.id}`} className="portal-need">
                <div className="copy" style={{ flex: 1 }}>
                  <strong>{project.name}</strong>
                  <div className="portal-progress" style={{ marginTop: 8 }}><span style={{ width: `${progress}%` }} /></div>
                </div>
                <span className="portal-muted">{project.deadline ? formatPortalDate(project.deadline) : project.stage.label}</span>
              </Link>
            );
          })}
        </div>
        <div className="portal-gantt">
          <div className="portal-gantt-months">
            <span />
            <div className="portal-gantt-scale">
              {months.map((month, index) => (
                <span key={month.toISOString()} style={{ left: `${(index / (months.length - 1)) * 100}%` }}>
                  {month.toLocaleString("en-CA", { month: "short", timeZone: "UTC" })}
                </span>
              ))}
              <span style={{ left: `${todayPct}%`, color: "#0055ff" }}>Today</span>
            </div>
            <span />
          </div>
          {dashboard.projects.map((project) => {
            const progress = Math.min(100, Math.max(4, project.stage.progress ?? 8));
            const bar = barPosition(project.startDate, project.deadline, start, end);
            const needsYou = needs.some((item) => item.href.includes(project.id)) || project.stage.status === "on_hold";
            return (
              <Link key={project.id} href={isSeoService(project.serviceType) ? `/portal/seo?property=${project.id}` : `/portal/projects/${project.id}`} className="portal-gantt-row">
                <div>
                  <div className="name" style={{ fontWeight: 500 }}>{project.name}</div>
                  <div className="portal-muted">{project.stage.label}</div>
                </div>
                <div className="portal-gantt-track">
                  <span className="portal-gantt-remain" style={{ left: `${bar.left}%`, width: `${bar.width}%` }} />
                  <span className="portal-gantt-bar" style={{ left: `${bar.left}%`, width: `${(bar.width * progress) / 100}%` }} />
                  <span className="portal-gantt-today" style={{ left: `${todayPct}%` }} />
                  {project.deadline ? <span className="portal-gantt-end" style={{ left: `${Math.min(88, bar.left + bar.width)}%` }}>{formatPortalDate(project.deadline)}</span> : null}
                </div>
                <div style={{ textAlign: "right" }}>
                  <PortalStatus tone={needsYou ? "warn" : "good"}>{needsYou ? "Needs you" : "On track"}</PortalStatus>
                </div>
              </Link>
            );
          })}
        </div>
      </PortalCard>
      </div>

      <div className="portal-grid-2">
        <div className="portal-overview-needs-desktop">
        <PortalCard title="Needs you" >
          <div className="portal-overview-needs">
            {needs.length === 0 ? <p className="portal-empty">Nothing is waiting on you right now.</p> : null}
            {needs.map((item) => (
              <div key={item.id} className="portal-need">
                <span className="portal-avatar vyntech">
                  {item.icon === "review" ? <Eye size={14} /> : item.icon === "pay" ? <Receipt size={14} /> : item.icon === "domain" ? <Globe size={14} /> : <PenLine size={14} />}
                </span>
                <div className="copy">
                  <strong>{item.title}</strong>
                  <span>{item.detail}</span>
                </div>
                <PortalButton href={item.href} variant={item.action === "Review" ? "primary" : "secondary"}>{item.action}</PortalButton>
              </div>
            ))}
          </div>
        </PortalCard>
        </div>
        {showBilling ? (
          <PortalCard title="Billing" action={<PortalButton href="/portal/billing" variant="ghost">All invoices</PortalButton>}>
            <p className="portal-figure">{formatCad(dashboard.outstandingBalance)}</p>
            <p className="portal-muted">Outstanding, CAD including HST</p>
            <div style={{ marginTop: 16 }}>
              {unpaid.length === 0 ? <p className="portal-empty">No open invoices are linked to this account.</p> : null}
              {unpaid.slice(0, 3).map((invoice) => (
                <div key={invoice.id} className="portal-need">
                  <div className="copy">
                    <strong>{invoice.invoiceNumber}</strong>
                    <span>{invoice.projectTitle || "Account invoice"}</span>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <div style={{ fontWeight: 500 }}>{formatCad(invoice.balance)}</div>
                    <PortalStatus tone={invoice.status === "overdue" ? "warn" : "info"}>{invoice.status === "overdue" ? "Overdue" : `Due ${formatPortalDate(invoice.dueDate)}`}</PortalStatus>
                  </div>
                </div>
              ))}
            </div>
            {contracted > 0 ? (
              <div style={{ marginTop: 16 }}>
                <p className="portal-muted">Contracted work invoiced {formatCad(invoiced)} of {formatCad(contracted)}</p>
                <div className="portal-progress" style={{ marginTop: 8 }}><span style={{ width: `${Math.min(100, (invoiced / contracted) * 100)}%` }} /></div>
              </div>
            ) : null}
          </PortalCard>
        ) : (
          <PortalCard title="Billing"><p className="portal-empty">Billing is available to the account owner, billing contact, and viewer.</p></PortalCard>
        )}
      </div>

      <div className="portal-grid-equal">
        <PortalCard title="Search visibility" action={<PortalButton href="/portal/seo" variant="ghost">SEO report</PortalButton>}>
          {latestKpis.length === 0 ? (
            <p className="portal-empty">Published search metrics appear here after Admin publishes an SEO report.</p>
          ) : (
            <>
              <div className="portal-grid-equal">
                {latestKpis.slice(0, 2).map((kpi) => (
                  <div key={kpi.label}>
                    <p className="portal-figure">{kpi.value || "—"}</p>
                    <p className="portal-muted">{kpi.label}</p>
                  </div>
                ))}
              </div>
              {visitSeries.some((item) => item.value > 0) ? (
                <div className="portal-bars" style={{ marginTop: 16 }}>
                  {visitSeries.map((item, index) => (
                    <span key={item.month} className={index === visitSeries.length - 1 ? "is-now" : ""} style={{ height: `${Math.max(8, (item.value / maxVisit) * 100)}%` }} title={`${item.month}: ${item.value}`} />
                  ))}
                </div>
              ) : null}
            </>
          )}
        </PortalCard>
        <PortalCard title="Domains and sites" action={<PortalButton href="/portal/domains" variant="ghost">Manage</PortalButton>}>
          {properties.filter((item) => item.domainName || item.productionUrl).length === 0 ? (
            <p className="portal-empty">No domain or live site is recorded yet.</p>
          ) : null}
          {properties.filter((item) => item.domainName || item.productionUrl).map((item) => {
            const days = daysUntil(item.domainExpiry);
            const renew = days !== null && days <= 30;
            return (
              <div key={item.id} className="portal-need">
                <div className="copy">
                  <strong>{item.domainName || item.productionUrl}</strong>
                  <span>{item.productionUrl || serviceLabel(item.serviceType)}</span>
                </div>
                <PortalStatus tone={renew ? "warn" : item.serviceSuspended ? "bad" : "good"}>
                  {renew ? "Renew" : item.serviceSuspended ? "Suspended" : "Recorded"}
                </PortalStatus>
              </div>
            );
          })}
        </PortalCard>
      </div>

      <PortalCard title="Latest from your team">
        {activity.length === 0 ? <p className="portal-empty">Published updates from VynTech will appear here.</p> : null}
        {activity.map((item) => (
          <div key={item.id} className="portal-need">
            <span className="portal-avatar vyntech">{portalInitials(item.name)}</span>
            <div className="copy">
              <strong>{item.name} · {item.text}</strong>
            </div>
            <span className="portal-muted">{item.project}</span>
            <span className="portal-muted">{item.when}</span>
          </div>
        ))}
      </PortalCard>
    </div>
  );
}
