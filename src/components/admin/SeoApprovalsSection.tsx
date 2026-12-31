"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { currentTorontoMonth, monthLabel, retainerLabel } from "@/lib/seo/constants";
import { formatPortalDate } from "@/lib/portal/format";

type Staff = { id: string; name: string; email: string; role: string };
type SeoProperty = {
  id: string;
  name: string;
  orgId: string;
  productionUrl: string | null;
  org: { name: string; status: string };
  seoEngagement: { id: string } | null;
};
type Engagement = {
  id: string;
  retainerStatus: string;
  startMonth: string;
  packageName: string | null;
  targetSiteUrl: string | null;
  targetMarket: string | null;
  org: { id: string; name: string; status: string };
  property: { id: string; name: string };
  teamLead: { id: string; name: string; email: string };
  members: { staffUser: { id: string; name: string } }[];
};
type QueueItem = {
  id: string;
  status: string;
  month?: string | null;
  version?: number;
  summary?: string;
  workCompleted?: string;
  nextMonthPlan?: string | null;
  body?: string;
  pageUrl?: string;
  proposedChange?: string;
  title?: string;
  fileName?: string;
  pdfFileName?: string | null;
  returnReason?: string | null;
  kpiSnapshot?: Array<{ label: string; value: string; asOfDate: string }> | null;
  engagementId?: string;
  engagement: { org: { name: string }; property: { name: string }; teamLead: { name: string } };
};
type KeywordRow = {
  id: string;
  engagementId: string;
  month: string;
  keyword: string;
  position: number | null;
  asOfDate: string;
  market: string | null;
  status: string;
};
type HistoryEvent = {
  id: string;
  itemType: string;
  action: string;
  actorType: string;
  createdAt: string;
  meta?: { reason?: string } | null;
  engagement: { org: { name: string }; property: { name: string } };
};

const card = "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm";
const field = "mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900";
const primary = "inline-flex items-center justify-center rounded-lg bg-[#0055FF] px-4 py-2.5 text-sm font-medium text-white";
const secondary = "inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700";

export default function SeoApprovalsSection({ isOwner }: { isOwner: boolean }) {
  const [staff, setStaff] = useState<Staff[]>([]);
  const [properties, setProperties] = useState<SeoProperty[]>([]);
  const [engagements, setEngagements] = useState<Engagement[]>([]);
  const [reports, setReports] = useState<QueueItem[]>([]);
  const [progress, setProgress] = useState<QueueItem[]>([]);
  const [reviews, setReviews] = useState<QueueItem[]>([]);
  const [deliverables, setDeliverables] = useState<QueueItem[]>([]);
  const [notices, setNotices] = useState<Array<{ id: string; title: string; body: string }>>([]);
  const [keywords, setKeywords] = useState<KeywordRow[]>([]);
  const [events, setEvents] = useState<HistoryEvent[]>([]);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<any>(null);
  const [form, setForm] = useState({
    propertyId: "",
    teamLeadId: "",
    memberIds: [] as string[],
    packageName: "",
    startMonth: currentTorontoMonth(),
    targetSiteUrl: "",
    targetMarket: "",
  });

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/seo", { cache: "no-store" });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setNotice({ tone: "error", text: data.error || "SEO approvals could not be loaded." });
      return;
    }
    setStaff(data.staff || []);
    setProperties(data.seoProperties || []);
    setEngagements(data.engagements || []);
    setReports(data.reports || []);
    setProgress(data.progress || []);
    setReviews(data.reviews || []);
    setDeliverables(data.deliverables || []);
    setNotices(data.notices || []);
    setKeywords(data.keywords || []);
    setEvents(data.events || []);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const leads = staff.filter((item) => item.role === "team_lead");
  const openProperties = properties.filter((item) => !item.seoEngagement && item.org.status !== "suspended" && item.org.status !== "archived");
  const submitted = useMemo(
    () => [
      ...reports.filter((item) => item.status === "submitted").map((item) => ({ ...item, type: "report" as const })),
      ...progress.filter((item) => item.status === "submitted").map((item) => ({ ...item, type: "progress" as const })),
      ...reviews.filter((item) => item.status === "submitted").map((item) => ({ ...item, type: "review" as const })),
      ...deliverables.filter((item) => item.status === "submitted").map((item) => ({ ...item, type: "deliverable" as const })),
    ],
    [reports, progress, reviews, deliverables]
  );
  const published = useMemo(
    () => [
      ...reports.filter((item) => item.status === "published").map((item) => ({ ...item, type: "report" as const })),
      ...progress.filter((item) => item.status === "published").map((item) => ({ ...item, type: "progress" as const })),
      ...reviews.filter((item) => item.status === "published").map((item) => ({ ...item, type: "review" as const })),
      ...deliverables.filter((item) => item.status === "published").map((item) => ({ ...item, type: "deliverable" as const })),
    ],
    [reports, progress, reviews, deliverables]
  );
  const submittedLabels = new Set(
    submitted.map((item) => {
      if (item.type === "report") return `Monthly report ${item.month} v${item.version || 1}`;
      if (item.type === "progress") return `Progress note ${item.month || ""}`.trim();
      if (item.type === "review") return `Review request for ${item.pageUrl || ""}`.trim();
      return item.title || "Deliverable";
    })
  );
  const visibleNotices = notices
    .filter((item) => item.title !== "SEO item waiting for approval" || submittedLabels.has(item.body))
    .slice(0, 5);

  async function post(body: Record<string, unknown>, success: string) {
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/seo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "SEO action failed.");
      setNotice({
        tone: "success",
        text: data.emailFailed ? `${success} The portal is updated, but a customer email could not be sent.` : success,
      });
      await load();
    } catch (e) {
      setNotice({ tone: "error", text: e instanceof Error ? e.message : "SEO action failed." });
    } finally {
      setBusy(false);
    }
  }

  async function openPreview(engagementId: string) {
    const res = await fetch(`/api/admin/seo/preview?engagementId=${encodeURIComponent(engagementId)}`, { cache: "no-store" });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setNotice({ tone: "error", text: data.error || "Preview could not be loaded." });
      return;
    }
    setPreview(data.preview);
  }

  return (
    <div className="space-y-5">
      {notice ? (
        <p role={notice.tone === "error" ? "alert" : "status"} className={`rounded-xl border px-4 py-3 text-sm ${notice.tone === "error" ? "border-red-200 bg-red-50 text-red-800" : "border-emerald-200 bg-emerald-50 text-emerald-800"}`}>
          {notice.text}
        </p>
      ) : null}

      {visibleNotices.map((item) => (
        <p key={item.id} className="text-sm text-slate-600">{item.title}: {item.body}</p>
      ))}

      {isOwner ? (
        <form
          className={card}
          onSubmit={(e) => {
            e.preventDefault();
            void post({ action: "create_engagement", ...form }, "SEO engagement created. The Team Lead can now work on Workflow.");
          }}
        >
          <h3 className="text-base font-semibold text-slate-900">Start SEO delivery</h3>
          <p className="mt-1 text-sm text-slate-500">Assign a Team Lead after the SEO service is attached to the customer portal.</p>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            <label className="text-xs font-medium text-slate-600">
              SEO service
              <select className={field} value={form.propertyId} onChange={(e) => setForm({ ...form, propertyId: e.target.value })} required>
                <option value="">Select SEO project</option>
                {openProperties.map((item) => (
                  <option key={item.id} value={item.id}>{item.org.name} · {item.name}</option>
                ))}
              </select>
            </label>
            <label className="text-xs font-medium text-slate-600">
              Team Lead
              <select className={field} value={form.teamLeadId} onChange={(e) => setForm({ ...form, teamLeadId: e.target.value })} required>
                <option value="">Select Team Lead</option>
                {leads.map((item) => (
                  <option key={item.id} value={item.id}>{item.name}</option>
                ))}
              </select>
            </label>
            <label className="text-xs font-medium text-slate-600">Start month<input className={field} value={form.startMonth} onChange={(e) => setForm({ ...form, startMonth: e.target.value })} required /></label>
            <label className="text-xs font-medium text-slate-600">Package / retainer<input className={field} value={form.packageName} onChange={(e) => setForm({ ...form, packageName: e.target.value })} /></label>
            <label className="text-xs font-medium text-slate-600">Target site URL<input className={field} value={form.targetSiteUrl} onChange={(e) => setForm({ ...form, targetSiteUrl: e.target.value })} /></label>
            <label className="text-xs font-medium text-slate-600">Target market / city<input className={field} value={form.targetMarket} onChange={(e) => setForm({ ...form, targetMarket: e.target.value })} placeholder="Mississauga, ON" /></label>
          </div>
          <fieldset className="mt-3">
            <legend className="text-xs font-medium text-slate-600">Team members</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {staff.filter((item) => item.role === "employee").map((item) => (
                <label key={item.id} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm">
                  <input
                    type="checkbox"
                    checked={form.memberIds.includes(item.id)}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        memberIds: e.target.checked ? [...form.memberIds, item.id] : form.memberIds.filter((id) => id !== item.id),
                      })
                    }
                  />
                  {item.name}
                </label>
              ))}
            </div>
          </fieldset>
          <button className={`${primary} mt-4`} disabled={busy} type="submit">{busy ? "Saving..." : "Create engagement and SEO board"}</button>
        </form>
      ) : (
        <p className="text-sm text-slate-600">You can review the approval queue. Only the owner can approve, return, unpublish, or set up an engagement.</p>
      )}

      <section className={card}>
        <h3 className="text-base font-semibold text-slate-900">Waiting for approval</h3>
        {submitted.length === 0 ? <p className="mt-3 text-sm text-slate-500">No SEO items are waiting.</p> : null}
        <div className="mt-4 space-y-3">
          {submitted.map((item) => (
            <QueueCard
              key={`${item.type}-${item.id}`}
              item={item}
              isOwner={isOwner}
              busy={busy}
              keywords={keywords.filter((row) => row.engagementId === item.engagementId && row.month === item.month)}
              onPublish={() => void post({ action: "publish", type: item.type, id: item.id }, "Published to the client portal.")}
              onReturn={(reason) => void post({ action: "return", type: item.type, id: item.id, reason }, "Returned to the Team Lead.")}
            />
          ))}
        </div>
      </section>

      <section className={card}>
        <h3 className="text-base font-semibold text-slate-900">Published items</h3>
        {published.length === 0 ? <p className="mt-3 text-sm text-slate-500">Nothing is published yet.</p> : null}
        <div className="mt-4 space-y-3">
          {published.map((item) => (
            <div key={`${item.type}-${item.id}`} className="rounded-xl border border-slate-200 p-4">
              <p className="font-medium text-slate-900">{labelFor(item)}</p>
              <p className="mt-1 text-sm text-slate-500">{item.engagement.org.name} · {item.engagement.property.name}</p>
              {isOwner ? (
                <button
                  type="button"
                  className={`${secondary} mt-3`}
                  disabled={busy}
                  onClick={() => {
                    const reason = window.prompt("Why should this item be unpublished?");
                    if (reason) void post({ action: "unpublish", type: item.type, id: item.id, reason }, "Unpublished. The customer can no longer see this item.");
                  }}
                >
                  Unpublish
                </button>
              ) : null}
            </div>
          ))}
        </div>
      </section>

      <section className={card}>
        <h3 className="text-base font-semibold text-slate-900">Active engagements</h3>
        <div className="mt-4 space-y-3">
          {engagements.map((item) => (
            <div key={item.id} className="rounded-xl border border-slate-200 p-4">
              <p className="font-medium text-slate-900">{item.org.name} · {item.property.name}</p>
              <p className="mt-1 text-sm text-slate-500">
                {retainerLabel(item.retainerStatus)} · Lead {item.teamLead.name}
                {item.targetMarket ? ` · ${item.targetMarket}` : ""}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" className={secondary} onClick={() => void openPreview(item.id)}>Client preview</button>
                {isOwner ? (
                  <>
                    <select
                      className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      defaultValue={item.teamLead.id}
                      onChange={(e) => void post({ action: "update_engagement", engagementId: item.id, teamLeadId: e.target.value }, "Team Lead updated. Drafts stay on this engagement.")}
                    >
                      {leads.map((lead) => (
                        <option key={lead.id} value={lead.id}>{lead.name}</option>
                      ))}
                    </select>
                    <select
                      className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      defaultValue={item.retainerStatus}
                      onChange={(e) => void post({ action: "update_engagement", engagementId: item.id, retainerStatus: e.target.value }, "Retainer status updated.")}
                    >
                      <option value="onboarding">Onboarding</option>
                      <option value="active">Active</option>
                      <option value="paused">Paused</option>
                      <option value="ended">Ended</option>
                    </select>
                  </>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className={card}>
        <h3 className="text-base font-semibold text-slate-900">Version history</h3>
        {events.length === 0 ? <p className="mt-3 text-sm text-slate-500">No SEO delivery events yet.</p> : null}
        <div className="mt-3 space-y-2">
          {events.slice(0, 20).map((item) => (
            <p key={item.id} className="text-sm text-slate-600">
              {formatPortalDate(item.createdAt)} · {item.engagement.org.name} · {item.itemType} · {item.action.replace(/_/g, " ")}
              {item.meta?.reason ? ` · ${item.meta.reason}` : ""}
            </p>
          ))}
        </div>
      </section>

      {preview ? (
        <section className={card}>
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-base font-semibold text-slate-900">Client preview</h3>
            <button type="button" className={secondary} onClick={() => setPreview(null)}>Close preview</button>
          </div>
          <p className="mt-2 text-sm text-slate-600">This is what the customer can see after approval. Drafts stay hidden.</p>
          <div className="mt-4 space-y-3 text-sm text-slate-700">
            <p><span className="font-medium">Status.</span> {retainerLabel(preview.retainerStatus)}</p>
            <p><span className="font-medium">Target market.</span> {preview.targetMarket || "Not recorded"}</p>
            <p><span className="font-medium">Target site.</span> {preview.targetSiteUrl || preview.property?.productionUrl || "Not recorded"}</p>
            {preview.progressNotes?.[0] ? <p><span className="font-medium">Latest progress.</span> {preview.progressNotes[0].body}</p> : <p>No mid-month progress has been published yet.</p>}
            {preview.reports?.[0] ? (
              <div>
                <p className="font-medium">Latest report · {monthLabel(preview.reports[0].month)} · version {preview.reports[0].version}</p>
                <p className="mt-1">{preview.reports[0].summary}</p>
                <p className="mt-1">Work completed. {preview.reports[0].workCompleted}</p>
                {preview.reports[0].nextMonthPlan ? <p className="mt-1">Next month. {preview.reports[0].nextMonthPlan}</p> : null}
              </div>
            ) : (
              <p>No monthly report has been published yet.</p>
            )}
            <div>
              <p className="font-medium">Keyword history</p>
              {(preview.keywords || []).length === 0 ? <p>No published keywords yet.</p> : null}
              {(preview.keywords || []).map((item: KeywordRow) => (
                <p key={item.id}>{item.keyword} · {item.position ?? "Not recorded"} · {formatPortalDate(item.asOfDate)}{item.market ? ` · ${item.market}` : ""}</p>
              ))}
            </div>
            <div>
              <p className="font-medium">Review requests</p>
              {(preview.reviews || []).length === 0 ? <p>No review requests are waiting.</p> : null}
              {(preview.reviews || []).map((item: { id: string; pageUrl: string; proposedChange: string }) => (
                <p key={item.id}>{item.pageUrl}: {item.proposedChange}</p>
              ))}
            </div>
            <div>
              <p className="font-medium">Published files</p>
              {(preview.deliverables || []).length === 0 && !(preview.reports || []).some((item: { pdfStoragePath?: string | null }) => item.pdfStoragePath) ? <p>No published SEO files yet.</p> : null}
              {(preview.reports || []).filter((item: { pdfStoragePath?: string | null }) => item.pdfStoragePath).map((item: { id: string; pdfFileName?: string | null; month: string }) => (
                <p key={item.id}>{item.pdfFileName || "SEO report"} · {item.month}</p>
              ))}
              {(preview.deliverables || []).map((item: { id: string; title: string; fileName: string }) => (
                <p key={item.id}>{item.title} · {item.fileName}</p>
              ))}
            </div>
          </div>
        </section>
      ) : null}
    </div>
  );
}

function labelFor(item: QueueItem & { type: string }) {
  if (item.type === "report") return `Report ${item.month ? monthLabel(item.month) : ""} v${item.version || 1}`;
  if (item.type === "progress") return `Progress ${item.month ? monthLabel(item.month) : ""}`;
  if (item.type === "review") return `Review ${item.pageUrl || ""}`;
  return item.title || "Deliverable";
}

function QueueCard({
  item,
  isOwner,
  busy,
  keywords,
  onPublish,
  onReturn,
}: {
  item: QueueItem & { type: string };
  isOwner: boolean;
  busy: boolean;
  keywords: KeywordRow[];
  onPublish: () => void;
  onReturn: (reason: string) => void;
}) {
  return (
    <div className="rounded-xl border border-slate-200 p-4">
      <p className="font-medium text-slate-900">{labelFor(item)}</p>
      <p className="mt-1 text-sm text-slate-500">{item.engagement.org.name} · {item.engagement.property.name} · Lead {item.engagement.teamLead.name}</p>
      <p className="mt-2 text-xs uppercase tracking-wide text-slate-500">Customer preview after approval</p>
      {item.summary ? <p className="mt-2 text-sm text-slate-700">{item.summary}</p> : null}
      {item.workCompleted ? <p className="mt-2 text-sm text-slate-700">Work completed. {item.workCompleted}</p> : null}
      {item.nextMonthPlan ? <p className="mt-2 text-sm text-slate-700">Next month: {item.nextMonthPlan}</p> : null}
      {Array.isArray(item.kpiSnapshot) ? item.kpiSnapshot.map((kpi) => (
        <p key={`${kpi.label}-${kpi.asOfDate}`} className="mt-1 text-sm text-slate-700">{kpi.label}: {kpi.value || "Not recorded"} · {formatPortalDate(kpi.asOfDate)}</p>
      )) : null}
      {keywords.map((row) => (
        <p key={row.id} className="mt-1 text-sm text-slate-700">{row.keyword} · {row.position ?? "Not recorded"} · {formatPortalDate(row.asOfDate)}</p>
      ))}
      {item.body ? <p className="mt-2 text-sm text-slate-700">{item.body}</p> : null}
      {item.pageUrl ? <p className="mt-2 text-sm text-slate-700">Page: {item.pageUrl}</p> : null}
      {item.proposedChange ? <p className="mt-2 text-sm text-slate-700">{item.proposedChange}</p> : null}
      {item.fileName || item.pdfFileName ? <p className="mt-2 text-sm text-slate-500">File: {item.fileName || item.pdfFileName}</p> : null}
      {isOwner ? (
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className={primary} disabled={busy} onClick={onPublish}>Approve and publish</button>
          <button
            type="button"
            className={secondary}
            disabled={busy}
            onClick={() => {
              const reason = window.prompt("Why is this being returned to the Team Lead?");
              if (reason) onReturn(reason);
            }}
          >
            Return
          </button>
        </div>
      ) : null}
    </div>
  );
}
