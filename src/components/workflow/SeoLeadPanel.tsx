"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { currentTorontoMonth, monthLabel, previousMonthKey, retainerLabel } from "@/lib/seo/constants";

type Notice = { id: string; title: string; body: string; createdAt: string };
type Keyword = {
  id: string;
  month: string;
  keyword: string;
  targetUrl: string | null;
  market: string | null;
  position: number | null;
  asOfDate: string;
  status: string;
};
type Report = {
  id: string;
  month: string;
  version: number;
  summary: string;
  workCompleted: string;
  nextMonthPlan: string | null;
  status: string;
  returnReason: string | null;
  pdfFileName: string | null;
  kpiSnapshot?: Array<{ label: string; value: string; asOfDate: string }> | null;
};
type Progress = { id: string; month: string; body: string; status: string; returnReason: string | null };
type Review = {
  id: string;
  pageUrl: string;
  proposedChange: string;
  status: string;
  returnReason: string | null;
  decision: string | null;
  customerComment: string | null;
};
type Deliverable = { id: string; title: string; status: string; returnReason: string | null; fileName: string };
type Engagement = {
  id: string;
  retainerStatus: string;
  startMonth: string;
  targetMarket: string | null;
  targetSiteUrl: string | null;
  packageName: string | null;
  property: { name: string };
  org: { name: string; status: string };
  reports: Report[];
  progressNotes: Progress[];
  keywords: Keyword[];
  reviews: Review[];
  deliverables: Deliverable[];
  completedTasks: { id: string; title: string; workDate: string }[];
};

const field = "mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900";

function kpiLines(snapshot?: Array<{ label: string; value: string; asOfDate: string }> | null) {
  if (!Array.isArray(snapshot) || snapshot.length === 0) return "";
  return snapshot.map((item) => `${item.label} | ${item.value === "Not recorded" ? "" : item.value} | ${String(item.asOfDate).slice(0, 10)}`).join("\n");
}

function parseKpiLines(text: string) {
  return text.split("\n").map((line) => line.trim()).filter(Boolean).map((line) => {
    const [label, value, asOfDate] = line.split("|").map((part) => part.trim());
    return { label, value, asOfDate };
  });
}

export default function SeoLeadPanel() {
  const [engagements, setEngagements] = useState<Engagement[]>([]);
  const [notices, setNotices] = useState<Notice[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const monthNow = currentTorontoMonth();

  const selected = engagements.find((item) => item.id === selectedId) || engagements[0] || null;

  const load = useCallback(async () => {
    const res = await fetch("/api/workflow/seo", { cache: "no-store" });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error || "SEO desk could not be loaded.");
      return;
    }
    setEngagements(data.engagements || []);
    setNotices(data.notices || []);
    setSelectedId((prev) => prev || data.engagements?.[0]?.id || "");
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const monthOptions = useMemo(() => {
    if (!selected) return [monthNow];
    const months = new Set<string>([monthNow, previousMonthKey(monthNow), selected.startMonth, previousMonthKey(selected.startMonth)]);
    for (const report of selected.reports) months.add(report.month);
    return Array.from(months).sort().reverse();
  }, [monthNow, selected]);

  async function postJson(body: Record<string, unknown>) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const res = await fetch("/api/workflow/seo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "SEO update failed.");
      setMessage("Saved.");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "SEO update failed.");
    } finally {
      setBusy(false);
    }
  }

  async function postForm(form: FormData) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const res = await fetch("/api/workflow/seo", { method: "POST", body: form });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Upload failed.");
      setMessage("File saved.");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed.");
    } finally {
      setBusy(false);
    }
  }

  if (!engagements.length && !error) return null;

  return (
    <section className="mb-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">SEO client updates</h2>
          <p className="mt-1 text-sm text-slate-600">Prepare the monthly pack, then submit it to Admin. The customer sees it only after approval.</p>
        </div>
        {selected ? (
          <select className="rounded-md border border-slate-300 px-3 py-2 text-sm" value={selected.id} onChange={(e) => setSelectedId(e.target.value)}>
            {engagements.map((item) => (
              <option key={item.id} value={item.id}>
                {item.org.name} · {item.property.name}
              </option>
            ))}
          </select>
        ) : null}
      </div>

      {error ? <p role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p> : null}
      {message ? <p className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{message}</p> : null}

      {notices[0] ? (
        <p className="mt-3 text-sm text-slate-600">
          Latest notice: {notices[0].title}. {notices[0].body}
        </p>
      ) : null}

      {selected ? (
        <div className="mt-4 space-y-4">
          <p className="text-sm text-slate-600">
            Status: {retainerLabel(selected.retainerStatus)}
            {selected.targetMarket ? ` · Market: ${selected.targetMarket}` : ""}
            {selected.packageName ? ` · ${selected.packageName}` : ""}
          </p>
          {selected.retainerStatus === "paused" || selected.retainerStatus === "ended" ? (
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
              This engagement is {selected.retainerStatus}. New client updates cannot be submitted.
            </p>
          ) : null}

          <ReportForm
            engagementId={selected.id}
            months={monthOptions}
            reports={selected.reports}
            completedTasks={selected.completedTasks || []}
            busy={busy}
            onSave={(payload) => postJson({ action: "save", type: "report", engagementId: selected.id, ...payload })}
            onSubmit={(id) => postJson({ action: "submit", type: "report", engagementId: selected.id, id })}
            onPdf={(reportId, file) => {
              const form = new FormData();
              form.set("action", "report_pdf");
              form.set("engagementId", selected.id);
              form.set("reportId", reportId);
              form.set("file", file);
              return postForm(form);
            }}
          />

          <ProgressForm
            months={monthOptions}
            notes={selected.progressNotes}
            busy={busy}
            onSave={(payload) => postJson({ action: "save", type: "progress", engagementId: selected.id, ...payload })}
            onSubmit={(id) => postJson({ action: "submit", type: "progress", engagementId: selected.id, id })}
          />

          <KeywordForm
            monthDefault={monthNow}
            market={selected.targetMarket || ""}
            keywords={selected.keywords}
            busy={busy}
            onSave={(month, keywords) => postJson({ action: "keywords", engagementId: selected.id, month, keywords })}
          />

          <ReviewForm
            reviews={selected.reviews}
            busy={busy}
            onSave={(payload) => postJson({ action: "save", type: "review", engagementId: selected.id, ...payload })}
            onSubmit={(id) => postJson({ action: "submit", type: "review", engagementId: selected.id, id })}
          />

          <FileForm
            deliverables={selected.deliverables}
            busy={busy}
            onUpload={(form) => {
              form.set("engagementId", selected.id);
              return postForm(form);
            }}
            onSubmit={(id) => postJson({ action: "submit", type: "deliverable", engagementId: selected.id, id })}
          />
        </div>
      ) : null}
    </section>
  );
}

function ReportForm({
  months,
  reports,
  completedTasks,
  busy,
  onSave,
  onSubmit,
  onPdf,
}: {
  engagementId: string;
  months: string[];
  reports: Report[];
  completedTasks: { id: string; title: string; workDate: string }[];
  busy: boolean;
  onSave: (payload: Record<string, unknown>) => Promise<void>;
  onSubmit: (id: string) => Promise<void>;
  onPdf: (reportId: string, file: File) => Promise<void>;
}) {
  const [month, setMonth] = useState(months[0] || currentTorontoMonth());
  const current = reports
    .filter((item) => item.month === month)
    .sort((a, b) => b.version - a.version)[0];
  const [summary, setSummary] = useState(current?.summary || "");
  const [workCompleted, setWorkCompleted] = useState(current?.workCompleted || "");
  const [nextMonthPlan, setNextMonthPlan] = useState(current?.nextMonthPlan || "");
  const [kpiText, setKpiText] = useState(kpiLines(current?.kpiSnapshot));

  useEffect(() => {
    setSummary(current?.summary || "");
    setWorkCompleted(current?.workCompleted || "");
    setNextMonthPlan(current?.nextMonthPlan || "");
    setKpiText(kpiLines(current?.kpiSnapshot));
  }, [current?.id, current?.summary, current?.workCompleted, current?.nextMonthPlan, current?.kpiSnapshot]);

  return (
    <div className="rounded-lg border border-slate-200 p-3">
      <h3 className="text-sm font-semibold text-slate-900">Monthly report</h3>
      <label className="mt-2 block text-xs text-slate-600">
        Month
        <select className={field} value={month} onChange={(e) => setMonth(e.target.value)}>
          {months.map((item) => (
            <option key={item} value={item}>{monthLabel(item)}</option>
          ))}
        </select>
      </label>
      {current?.status === "returned" && current.returnReason ? (
        <p className="mt-2 text-sm text-red-700">Admin returned this report: {current.returnReason}</p>
      ) : null}
      {current ? <p className="mt-2 text-xs text-slate-500">Version {current.version} · {current.status}</p> : null}
      <label className="mt-2 block text-xs text-slate-600">Client summary<textarea className={field} rows={3} value={summary} onChange={(e) => setSummary(e.target.value)} /></label>
      <label className="mt-2 block text-xs text-slate-600">Work completed<textarea className={field} rows={3} value={workCompleted} onChange={(e) => setWorkCompleted(e.target.value)} /></label>
      {completedTasks.length ? (
        <div className="mt-2">
          <p className="text-xs text-slate-500">Add completed Workflow tasks to the client summary. Internal assignee names stay hidden.</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {completedTasks.slice(0, 12).map((task) => (
              <button
                key={task.id}
                type="button"
                className="rounded-md border border-slate-300 px-2 py-1 text-xs"
                onClick={() => setWorkCompleted((prev) => (prev.includes(task.title) ? prev : [prev, task.title].filter(Boolean).join("\n")))}
              >
                {task.title}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      <label className="mt-2 block text-xs text-slate-600">Next month plan<textarea className={field} rows={2} value={nextMonthPlan} onChange={(e) => setNextMonthPlan(e.target.value)} /></label>
      <label className="mt-2 block text-xs text-slate-600">
        KPI snapshot
        <textarea className={field} rows={3} value={kpiText} onChange={(e) => setKpiText(e.target.value)} placeholder="Organic clicks | 420 | 2026-12-28" />
      </label>
      <p className="mt-1 text-xs text-slate-500">One KPI per line: label | value or blank | as-of date YYYY-MM-DD. Missing values show as Not recorded.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" disabled={busy} className="rounded-md bg-[#0055FF] px-3 py-2 text-sm text-white" onClick={() => void onSave({ month, summary, workCompleted, nextMonthPlan, kpiSnapshot: parseKpiLines(kpiText) })}>
          Save draft
        </button>
        {current && (current.status === "draft" || current.status === "returned" || current.status === "unpublished") ? (
          <button type="button" disabled={busy} className="rounded-md border border-slate-300 px-3 py-2 text-sm" onClick={() => void onSubmit(current.id)}>
            Submit to Admin
          </button>
        ) : null}
      </div>
      {current && (current.status === "draft" || current.status === "returned") ? (
        <label className="mt-3 block text-xs text-slate-600">
          Optional PDF
          <input
            className="mt-1 block text-sm"
            type="file"
            accept="application/pdf"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void onPdf(current.id, file);
            }}
          />
          {current.pdfFileName ? <span className="mt-1 block">{current.pdfFileName}</span> : null}
        </label>
      ) : null}
    </div>
  );
}

function ProgressForm({
  months,
  notes,
  busy,
  onSave,
  onSubmit,
}: {
  months: string[];
  notes: Progress[];
  busy: boolean;
  onSave: (payload: Record<string, string>) => Promise<void>;
  onSubmit: (id: string) => Promise<void>;
}) {
  const [month, setMonth] = useState(months[0] || currentTorontoMonth());
  const [body, setBody] = useState("");
  const draft = notes.find((item) => item.status === "draft" || item.status === "returned");
  return (
    <div className="rounded-lg border border-slate-200 p-3">
      <h3 className="text-sm font-semibold text-slate-900">Mid-month progress</h3>
      {draft?.returnReason ? <p className="mt-2 text-sm text-red-700">Admin returned this note: {draft.returnReason}</p> : null}
      <label className="mt-2 block text-xs text-slate-600">
        Month
        <select className={field} value={month} onChange={(e) => setMonth(e.target.value)}>
          {months.map((item) => (
            <option key={item} value={item}>{monthLabel(item)}</option>
          ))}
        </select>
      </label>
      <label className="mt-2 block text-xs text-slate-600">Client update<textarea className={field} rows={3} value={body} onChange={(e) => setBody(e.target.value)} /></label>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" disabled={busy} className="rounded-md border border-slate-300 px-3 py-2 text-sm" onClick={() => void onSave({ id: draft?.id || "", month, body })}>
          Save progress draft
        </button>
        {draft ? (
          <button type="button" disabled={busy} className="rounded-md bg-[#0055FF] px-3 py-2 text-sm text-white" onClick={() => void onSubmit(draft.id)}>
            Submit to Admin
          </button>
        ) : null}
      </div>
    </div>
  );
}

function KeywordForm({
  monthDefault,
  market,
  keywords,
  busy,
  onSave,
}: {
  monthDefault: string;
  market: string;
  keywords: Keyword[];
  busy: boolean;
  onSave: (month: string, keywords: Array<Record<string, string>>) => Promise<void>;
}) {
  const [month, setMonth] = useState(monthDefault);
  const [text, setText] = useState("");
  const monthRows = keywords.filter((item) => item.month === month);
  return (
    <div className="rounded-lg border border-slate-200 p-3">
      <h3 className="text-sm font-semibold text-slate-900">Keywords</h3>
      <p className="mt-1 text-xs text-slate-500">One keyword per line: keyword | position or blank | as-of date YYYY-MM-DD | target URL</p>
      <label className="mt-2 block text-xs text-slate-600">
        Month
        <input className={field} value={month} onChange={(e) => setMonth(e.target.value)} />
      </label>
      <textarea className={field} rows={4} value={text} onChange={(e) => setText(e.target.value)} placeholder="dentist mississauga | 8 | 2026-12-15 | https://example.com" />
      {monthRows.length ? (
        <ul className="mt-2 space-y-1 text-xs text-slate-600">
          {monthRows.map((item) => (
            <li key={item.id}>{item.keyword} · {item.position ?? "Not recorded"} · {item.asOfDate ? String(item.asOfDate).slice(0, 10) : "No as-of date"} · {item.status}</li>
          ))}
        </ul>
      ) : null}
      <button
        type="button"
        disabled={busy}
        className="mt-3 rounded-md border border-slate-300 px-3 py-2 text-sm"
        onClick={() => {
          const rows = text.split("\n").map((line) => line.trim()).filter(Boolean).map((line) => {
            const [keyword, position, asOfDate, targetUrl] = line.split("|").map((part) => part.trim());
            return { keyword, position, asOfDate, targetUrl, market };
          });
          void onSave(month, rows);
        }}
      >
        Save draft keywords
      </button>
    </div>
  );
}

function ReviewForm({
  reviews,
  busy,
  onSave,
  onSubmit,
}: {
  reviews: Review[];
  busy: boolean;
  onSave: (payload: Record<string, string>) => Promise<void>;
  onSubmit: (id: string) => Promise<void>;
}) {
  const [pageUrl, setPageUrl] = useState("");
  const [proposedChange, setProposedChange] = useState("");
  const draft = reviews.find((item) => item.status === "draft" || item.status === "returned");
  return (
    <div className="rounded-lg border border-slate-200 p-3">
      <h3 className="text-sm font-semibold text-slate-900">Content review request</h3>
      {draft?.returnReason ? <p className="mt-2 text-sm text-red-700">Admin returned this request: {draft.returnReason}</p> : null}
      <label className="mt-2 block text-xs text-slate-600">Page URL<input className={field} value={pageUrl} onChange={(e) => setPageUrl(e.target.value)} /></label>
      <label className="mt-2 block text-xs text-slate-600">Proposed change<textarea className={field} rows={3} value={proposedChange} onChange={(e) => setProposedChange(e.target.value)} /></label>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" disabled={busy} className="rounded-md border border-slate-300 px-3 py-2 text-sm" onClick={() => void onSave({ id: draft?.id || "", pageUrl, proposedChange })}>
          Save review draft
        </button>
        {draft ? (
          <button type="button" disabled={busy} className="rounded-md bg-[#0055FF] px-3 py-2 text-sm text-white" onClick={() => void onSubmit(draft.id)}>
            Submit to Admin
          </button>
        ) : null}
      </div>
      {reviews.filter((item) => item.status === "decided").slice(0, 3).map((item) => (
        <p key={item.id} className="mt-2 text-xs text-slate-600">{item.pageUrl}: {item.decision}{item.customerComment ? ` · ${item.customerComment}` : ""}</p>
      ))}
    </div>
  );
}

function FileForm({
  deliverables,
  busy,
  onUpload,
  onSubmit,
}: {
  deliverables: Deliverable[];
  busy: boolean;
  onUpload: (form: FormData) => Promise<void>;
  onSubmit: (id: string) => Promise<void>;
}) {
  async function onSubmitForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await onUpload(form);
    event.currentTarget.reset();
  }
  const draft = deliverables.find((item) => item.status === "draft" || item.status === "returned");
  return (
    <div className="rounded-lg border border-slate-200 p-3">
      <h3 className="text-sm font-semibold text-slate-900">Deliverable file</h3>
      <form onSubmit={onSubmitForm} className="mt-2 space-y-2">
        <input className={field} name="title" placeholder="File title" required />
        <select className={field} name="kind" defaultValue="content">
          <option value="content">Content</option>
          <option value="audit">Audit</option>
          <option value="other">Other</option>
        </select>
        <input className="block text-sm" type="file" name="file" required />
        <button disabled={busy} className="rounded-md border border-slate-300 px-3 py-2 text-sm" type="submit">Save file draft</button>
      </form>
      {draft ? (
        <button type="button" disabled={busy} className="mt-2 rounded-md bg-[#0055FF] px-3 py-2 text-sm text-white" onClick={() => void onSubmit(draft.id)}>
          Submit {draft.title} to Admin
        </button>
      ) : null}
    </div>
  );
}
