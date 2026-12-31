import Link from "next/link";
import { Download } from "lucide-react";
import SeoReviewActions from "@/components/portal/SeoReviewActions";
import { PortalButton, PortalCard, PortalHeadline, PortalStatus } from "@/components/portal/portal-ui";
import { canDecideSeoReview, canViewSeo } from "@/lib/portal/acl";
import { formatPortalDate, resolvePortalProperty } from "@/lib/portal/format";
import { requirePortalPage } from "@/lib/portal/page-data";
import { monthLabel, retainerLabel } from "@/lib/seo/constants";
import { loadPortalSeo } from "@/lib/seo/items";

export const dynamic = "force-dynamic";

const TABS = [
  ["progress", "Progress"],
  ["keywords", "Keywords"],
  ["content", "Content"],
  ["technical", "Technical health"],
  ["local", "Local listing"],
] as const;

function kpiValue(kpis: Array<{ label: string; value: string; asOfDate: string }>, pattern: RegExp) {
  return kpis.find((item) => pattern.test(item.label)) || null;
}

export default async function PortalSeoPage({ searchParams }: { searchParams: { property?: string; tab?: string } }) {
  const { session, selected, properties } = await requirePortalPage(searchParams.property);
  if (!canViewSeo(session.role)) return <p className="portal-empty">Your role cannot view SEO records.</p>;
  const seoProperty = resolvePortalProperty(properties, selected, "seo");
  if (!seoProperty || seoProperty.serviceType !== "seo-digital-marketing") {
    return (
      <div className="portal-page">
        <PortalHeadline title="SEO" description="No SEO service is attached to this account." />
      </div>
    );
  }

  const seo = await loadPortalSeo(session.orgId, seoProperty.id);
  const tab = searchParams.tab || "progress";
  const latestReport = seo?.reports[0] || null;
  const previousReport = seo?.reports[1] || null;
  const kpis = Array.isArray(latestReport?.kpiSnapshot) ? latestReport?.kpiSnapshot as Array<{ label: string; value: string; asOfDate: string }> : [];
  const latestMonth = seo?.keywords[0]?.month || "";
  const previousMonth = seo?.keywords.find((item) => item.month !== latestMonth)?.month || "";
  const latestKeywords = (seo?.keywords || []).filter((item) => item.month === latestMonth);
  const previousKeywords = (seo?.keywords || []).filter((item) => item.month === previousMonth);
  const pageOne = latestKeywords.filter((item) => item.position != null && item.position <= 10).length;
  const buckets = [
    { label: "Positions 1 to 3", test: (value: number | null) => value != null && value <= 3 },
    { label: "Positions 4 to 10", test: (value: number | null) => value != null && value >= 4 && value <= 10 },
    { label: "Positions 11 to 20", test: (value: number | null) => value != null && value >= 11 && value <= 20 },
    { label: "Below position 20", test: (value: number | null) => value == null || value > 20 },
  ].map((bucket) => ({
    ...bucket,
    now: latestKeywords.filter((item) => bucket.test(item.position)).length,
    was: previousKeywords.filter((item) => bucket.test(item.position)).length,
  }));
  const maxBucket = Math.max(1, ...buckets.map((item) => item.now));
  const title =
    tab === "keywords" && latestKeywords.length
      ? `${pageOne} of ${latestKeywords.length} keywords are on page one`
      : tab === "content"
        ? `${(seo?.deliverables || []).length} published content file${(seo?.deliverables || []).length === 1 ? "" : "s"}`
        : tab === "technical"
          ? (kpiValue(kpis, /health|score/i)?.value ? `Your site scores ${kpiValue(kpis, /health|score/i)?.value}` : "Technical health")
          : tab === "local"
            ? (kpiValue(kpis, /call/i)?.value ? `${kpiValue(kpis, /call/i)?.value} people called you from Google` : "Local listing")
            : latestReport?.summary || `${seoProperty.name} SEO`;

  return (
    <div className="portal-page">
      <PortalHeadline
        title={title}
        description={seo ? `${retainerLabel(seo.retainerStatus)}. Written updates appear after Admin approval.` : "The first published update will appear after Admin approval."}
        actions={(
          <>
            <PortalButton href={`/portal/support?property=${seoProperty.id}&seo=${encodeURIComponent(latestReport?.month || seo?.startMonth || "current")}`} variant="secondary">Book the next strategy call</PortalButton>
            {latestReport?.pdfStoragePath ? (
              <a className="portal-btn portal-btn-primary" href={`/api/portal/seo/files/${latestReport.id}?kind=report`}><Download size={16} />Download report</a>
            ) : null}
          </>
        )}
      />

      <div className="portal-tabs">
        {TABS.map(([key, label]) => (
          <Link key={key} href={`/portal/seo?property=${seoProperty.id}&tab=${key}`} className={`portal-tab${tab === key ? " is-active" : ""}`}>{label}</Link>
        ))}
      </div>

      {tab === "progress" ? (
        <>
          <div className="portal-grid-4">
            {[
              ...kpis.slice(0, 4),
              { label: "Retainer", value: seo ? retainerLabel(seo.retainerStatus) : "Onboarding", asOfDate: "" },
              { label: "Target market", value: seo?.targetMarket || "Not recorded", asOfDate: "" },
              { label: "Keywords published", value: String(seo?.keywords.length || 0), asOfDate: "" },
              { label: "Target site", value: seo?.targetSiteUrl || seoProperty.productionUrl || "Not recorded", asOfDate: "" },
            ].slice(0, 4).map((kpi) => (
              <div key={kpi.label} className="portal-metric">
                <div className="label">{kpi.label}</div>
                <div className="value">{kpi.value || "Not recorded"}</div>
                {kpi.asOfDate ? <div className="hint">As of {formatPortalDate(kpi.asOfDate)}</div> : null}
              </div>
            ))}
          </div>
          <div className="portal-grid-2">
            <PortalCard title="Keywords" action={<PortalButton href={`/portal/seo?property=${seoProperty.id}&tab=keywords`} variant="ghost">All keywords</PortalButton>}>
              {latestKeywords.length === 0 ? <p className="portal-empty">No published keywords yet.</p> : (
                <table className="portal-table">
                  <thead><tr><th>Search term</th><th>Page that ranks</th><th>Position</th><th>As of</th></tr></thead>
                  <tbody>
                    {latestKeywords.slice(0, 7).map((keyword) => (
                      <tr key={keyword.id}><td className="name">{keyword.keyword}</td><td>{keyword.targetUrl || "—"}</td><td>{keyword.position ?? "—"}</td><td>{formatPortalDate(keyword.asOfDate)}</td></tr>
                    ))}
                  </tbody>
                </table>
              )}
            </PortalCard>
            <PortalCard title="Work this month">
              <p>{seo?.progressNotes[0]?.body || latestReport?.workCompleted || "The first published progress note will appear after Admin approval."}</p>
              {latestReport?.nextMonthPlan ? <p className="portal-muted" style={{ marginTop: 12 }}>{latestReport.nextMonthPlan}</p> : null}
            </PortalCard>
          </div>
        </>
      ) : null}

      {tab === "keywords" ? (
        <>
          <PortalCard title="Where your keywords rank" action={<span className="portal-muted">{previousMonth ? `Now, compared with ${monthLabel(previousMonth)}` : "Current published month"}</span>}>
            {buckets.map((bucket) => (
              <div key={bucket.label} className="portal-rank">
                <span>{bucket.label}</span>
                <div className="portal-rank-bar"><span style={{ width: `${(bucket.now / maxBucket) * 100}%` }} /></div>
                <strong>{bucket.now}</strong>
                <span className="portal-muted">{previousMonth ? `was ${bucket.was}` : ""}</span>
              </div>
            ))}
          </PortalCard>
          <PortalCard title="All keywords" action={<PortalButton href={`/portal/support?property=${seoProperty.id}`} variant="ghost">Suggest a keyword</PortalButton>}>
            {!seo || seo.keywords.length === 0 ? <p className="portal-empty">No published keywords yet. Rankings appear only after Admin approval.</p> : (
              <table className="portal-table">
                <thead><tr><th>Search term</th><th>Page that ranks</th><th>Searches a month</th><th>Position</th><th>Since {previousMonth ? monthLabel(previousMonth) : "last month"}</th></tr></thead>
                <tbody>
                  {latestKeywords.slice(0, 10).map((keyword) => {
                    const previous = previousKeywords.find((item) => item.keyword === keyword.keyword);
                    const change = previous?.position != null && keyword.position != null ? previous.position - keyword.position : null;
                    return (
                      <tr key={keyword.id}>
                        <td className="name">{keyword.keyword}</td>
                        <td>{keyword.targetUrl || "—"}</td>
                        <td>Not recorded</td>
                        <td>{keyword.position ?? "—"}</td>
                        <td>{change == null ? "—" : change === 0 ? "No change" : change > 0 ? `↑ ${change}` : `↓ ${Math.abs(change)}`}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
            {latestKeywords.length > 10 ? <p className="portal-muted" style={{ marginTop: 12 }}>Showing 10 of {latestKeywords.length} published keywords. Search volume is not recorded on published keywords.</p> : <p className="portal-muted" style={{ marginTop: 12 }}>Search volume is not recorded on published keywords.</p>}
          </PortalCard>
        </>
      ) : null}

      {tab === "content" ? (
        <>
          <PortalCard title={`${latestReport ? monthLabel(latestReport.month) : "Content"} plan`} action={<span className="portal-muted">{(seo?.reviews.length || 0) + (seo?.deliverables.length || 0)} published items</span>}>
            {(seo?.reviews.length || 0) + (seo?.deliverables.length || 0) === 0 ? <p className="portal-empty">No published content reviews or files yet.</p> : (
              <table className="portal-table">
                <thead><tr><th>Article</th><th>Target keyword</th><th>Writer</th><th>Publishes</th><th>Status</th><th /></tr></thead>
                <tbody>
                  {(seo?.reviews || []).map((review) => (
                    <tr key={review.id}>
                      <td className="name">{review.pageUrl}</td>
                      <td>{review.proposedChange}</td>
                      <td>VynTech</td>
                      <td>{formatPortalDate(review.publishedAt)}</td>
                      <td><PortalStatus tone={review.status === "decided" ? "good" : "info"}>{review.status === "decided" ? (review.decision === "approved" ? "Approved" : "Changes requested") : "In review"}</PortalStatus></td>
                      <td>{review.status === "published" && canDecideSeoReview(session.role) ? <SeoReviewActions reviewId={review.id} /> : review.fileName ? <span className="portal-muted">{review.fileName}</span> : null}</td>
                    </tr>
                  ))}
                  {(seo?.deliverables || []).map((file) => (
                    <tr key={file.id}>
                      <td className="name">{file.title}</td>
                      <td>{file.kind}</td>
                      <td>VynTech</td>
                      <td>{formatPortalDate(file.publishedAt)}</td>
                      <td><PortalStatus tone="good">Published</PortalStatus></td>
                      <td><a className="portal-btn portal-btn-ghost" href={`/api/portal/seo/files/${file.id}`}>Open</a></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </PortalCard>
          <PortalCard title="Best articles, last 90 days">
            <table className="portal-table">
              <thead><tr><th>Article</th><th>Visits</th><th>Leads</th><th>Average position</th></tr></thead>
              <tbody>
                <tr><td colSpan={4} className="portal-empty">Article visits, leads, and average position appear here when a published SEO report includes them. Live Google Analytics is not connected to this portal.</td></tr>
              </tbody>
            </table>
          </PortalCard>
        </>
      ) : null}

      {tab === "technical" ? (
        <>
          <div className="portal-grid-4">
            {[
              { label: "Health score", match: /health|score/i },
              { label: "Pages in Google", match: /page|index/i },
              { label: "Broken links", match: /broken|404|link/i },
              { label: "Mobile page speed", match: /speed|lighthouse|mobile/i },
            ].map((metric) => {
              const found = kpiValue(kpis, metric.match);
              return (
                <div key={metric.label} className="portal-metric">
                  <div className="label">{metric.label}</div>
                  <div className="value">{found?.value || "Not published"}</div>
                  <div className="hint">{found?.asOfDate ? `As of ${formatPortalDate(found.asOfDate)}` : "Waiting for a published report"}</div>
                </div>
              );
            })}
          </div>
          <PortalCard title="Being fixed" action={<span className="portal-muted">{(seo?.progressNotes || []).length} published note{(seo?.progressNotes || []).length === 1 ? "" : "s"}</span>}>
            {(seo?.progressNotes || []).length === 0 ? <p className="portal-empty">Open technical issues appear here when VynTech publishes them in a progress note or report.</p> : (
              <table className="portal-table">
                <thead><tr><th>Issue</th><th>Pages</th><th>Effect</th><th>Fixed by</th><th>Status</th></tr></thead>
                <tbody>
                  {(seo?.progressNotes || []).slice(0, 6).map((note) => (
                    <tr key={note.id}>
                      <td className="name">{note.body}</td>
                      <td>Not recorded</td>
                      <td>Not recorded</td>
                      <td>{monthLabel(note.month)}</td>
                      <td><PortalStatus tone="info">Published</PortalStatus></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </PortalCard>
          <PortalCard title="Fixed this month">
            {!latestReport?.workCompleted ? <p className="portal-empty">Completed technical work appears here after Admin publishes the monthly report.</p> : (
              latestReport.workCompleted.split(/\n+/).filter(Boolean).map((line) => (
                <div key={line} className="portal-need">
                  <div className="copy"><strong>{line}</strong></div>
                  <span className="portal-muted">{formatPortalDate(latestReport.publishedAt)}</span>
                </div>
              ))
            )}
            {previousReport ? <p className="portal-muted" style={{ marginTop: 12 }}>Previous report: {previousReport.summary}</p> : null}
          </PortalCard>
        </>
      ) : null}

      {tab === "local" ? (
        <>
          <div className="portal-grid-4">
            {[
              { label: "Calls", match: /call/i },
              { label: "Direction requests", match: /direction/i },
              { label: "Profile views", match: /profile|view/i },
              { label: "Rating", match: /rating|review/i },
            ].map((metric) => {
              const found = kpiValue(kpis, metric.match);
              return (
                <div key={metric.label} className="portal-metric">
                  <div className="label">{metric.label}</div>
                  <div className="value">{found?.value || "Not published"}</div>
                  <div className="hint">{found?.asOfDate ? `As of ${formatPortalDate(found.asOfDate)}` : "Waiting for a published report"}</div>
                </div>
              );
            })}
          </div>
          <div className="portal-grid-2">
            <PortalCard title="Latest reviews" action={<PortalButton href={`/portal/support?property=${seoProperty.id}`} variant="ghost">Ask a customer for a review</PortalButton>}>
              <p className="portal-empty">Google review text is not connected to this portal. Published listing notes appear in the monthly report.</p>
              {latestReport?.summary ? <p style={{ marginTop: 12 }}>{latestReport.summary}</p> : null}
            </PortalCard>
            <PortalCard title="Map ranking by city">
              <p className="portal-muted">Target market: {seo?.targetMarket || "Not recorded"}</p>
              {latestKeywords.filter((item) => item.market).length === 0 ? <p className="portal-empty">City rankings appear when published keywords include a market.</p> : null}
              {latestKeywords.filter((item) => item.market).map((keyword) => (
                <div key={keyword.id} className="portal-need">
                  <div className="copy"><strong>{keyword.market}</strong><span>{keyword.keyword}</span></div>
                  <span>{keyword.position ?? "—"}</span>
                </div>
              ))}
            </PortalCard>
          </div>
        </>
      ) : null}
    </div>
  );
}
