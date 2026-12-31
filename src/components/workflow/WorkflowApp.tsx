"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import VynTechLogo from "@/components/VynTechLogo";
import { heatmapTone, isWeekendKey, todayKey, formatDuration, formatFileSize, computeTaskTiming, workLinkLabel, type TaskTimingSummary } from "@/lib/workflow-progress";
import { useWorkflowTheme, workflowUi } from "@/components/workflow/workflow-theme";
import { useLivePoll } from "@/hooks/useLivePoll";
import { MAX_ATTACHMENT_BYTES, MAX_ATTACHMENTS_PER_TASK } from "@/lib/workflow-attachments-limits";
import SeoLeadPanel from "@/components/workflow/SeoLeadPanel";

type Staff = { id: string; name: string; email: string; role: string; color: string };
type WProject = {
  id: string;
  projectName: string;
  companyName: string;
  status: string;
  progress: number;
  phaseLabel: string;
  source?: string;
};
type WAttachment = {
  id: string;
  taskId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
  uploadedBy?: { id: string; name: string } | null;
};
type PendingFile = { id: string; file: File; previewUrl: string | null };
type WTask = {
  id: string;
  title: string;
  description: string;
  workLink?: string;
  status: "todo" | "in_progress" | "done" | "blocked";
  priority: string;
  workDate: string;
  createdById: string;
  assignedToId: string;
  createdAt?: string;
  statusChangedAt?: string;
  cycleStartedAt?: string;
  startedAt?: string | null;
  completedAt?: string | null;
  firstBlockedAt?: string | null;
  todoMs?: number;
  inProgressMs?: number;
  blockedMs?: number;
  timing?: TaskTimingSummary;
  attachments?: WAttachment[];
  projectId?: string | null;
  project?: { id: string; name: string; source?: string } | null;
  createdBy?: { id: string; name: string; color: string };
  assignedTo?: { id: string; name: string; color: string };
};

type Ui = ReturnType<typeof workflowUi>;

const STATUS_LABEL: Record<WTask["status"], string> = {
  todo: "To do",
  in_progress: "In progress",
  done: "Done",
  blocked: "On hold",
};

const COLUMNS: WTask["status"][] = ["todo", "in_progress", "done", "blocked"];

function statusChip(status: WTask["status"], isDark: boolean) {
  if (status === "todo") return isDark ? "bg-white/10 text-white/70" : "bg-slate-100 text-slate-600";
  if (status === "in_progress") return isDark ? "bg-sky-500/20 text-sky-300" : "bg-sky-100 text-sky-700";
  if (status === "done") return isDark ? "bg-emerald-500/20 text-emerald-300" : "bg-emerald-100 text-emerald-700";
  return isDark ? "bg-amber-500/20 text-amber-300" : "bg-amber-100 text-amber-800";
}

function priorityChip(priority: string, isDark: boolean) {
  const p = priority.toLowerCase();
  if (p === "high") {
    return isDark
      ? "bg-red-500/25 text-red-300 border-red-500/40"
      : "bg-red-100 text-red-700 border-red-300";
  }
  if (p === "low") {
    return isDark
      ? "bg-slate-500/25 text-slate-300 border-slate-500/40"
      : "bg-slate-100 text-slate-600 border-slate-300";
  }
  return isDark
    ? "bg-amber-500/25 text-amber-200 border-amber-500/40"
    : "bg-amber-100 text-amber-800 border-amber-300";
}

function cellClass(percent: number | null, isDark: boolean) {
  const tone = heatmapTone(percent);
  if (tone === "empty") return isDark ? "bg-white/[0.04] border-white/10" : "bg-slate-50 border-slate-200";
  if (tone === "zero") return isDark ? "bg-white/10 border-white/15" : "bg-slate-200 border-slate-300";
  if (tone === "low") return "bg-amber-400/40 border-amber-400/50";
  if (tone === "mid") return isDark ? "bg-white/35 border-white/45" : "bg-slate-500/45 border-slate-500/50";
  return "bg-emerald-500/45 border-emerald-400/50";
}

function formatDay(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-CA", {
    weekday: "long",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function inboxKeep(t: WTask, userId: string) {
  return t.assignedToId === userId && t.createdById !== userId && t.status !== "done";
}

function TimingMeter({
  label,
  value,
  hint,
  tone,
  isDark,
}: {
  label: string;
  value: string;
  hint: string;
  tone: "work" | "hold" | "total" | "info";
  isDark: boolean;
}) {
  const accent =
    tone === "work"
      ? isDark
        ? "bg-white"
        : "bg-slate-900"
      : tone === "hold"
        ? "bg-amber-500"
        : tone === "info"
          ? "bg-emerald-500"
          : isDark
            ? "bg-white/35"
            : "bg-slate-400";
  const shell = isDark
    ? "bg-white/[0.04] ring-1 ring-inset ring-white/10"
    : "bg-white ring-1 ring-inset ring-slate-200/90 shadow-[0_1px_0_rgba(15,23,42,0.04)]";
  const valueClass = isDark ? "text-white" : "text-slate-900";
  const labelClass = isDark ? "text-white/45" : "text-slate-500";

  return (
    <div title={hint} className={`relative w-full overflow-hidden rounded-md ${shell} pl-3 pr-2.5 py-2`}>
      <span className={`absolute inset-y-0 left-0 w-[3px] ${accent}`} aria-hidden />
      <p className={`text-[9px] font-medium uppercase tracking-[0.08em] ${labelClass}`}>{label}</p>
      <p className={`text-[13px] font-semibold tabular-nums leading-tight mt-0.5 ${valueClass}`}>{value}</p>
    </div>
  );
}

const TaskCard = memo(function TaskCard({
  t,
  showDate,
  user,
  staff,
  projects,
  ui,
  isDark,
  readOnly,
  attachmentsReadOnly,
  attachmentBase,
  onPatch,
  onRemove,
  onAttachmentsChange,
}: {
  t: WTask;
  showDate?: boolean;
  user: Staff;
  staff: Staff[];
  projects: WProject[];
  ui: Ui;
  isDark: boolean;
  readOnly?: boolean;
  /** When set, overrides readOnly for file attach/remove only */
  attachmentsReadOnly?: boolean;
  attachmentBase: string;
  onPatch: (id: string, body: Record<string, unknown>) => void;
  onRemove: (id: string) => void;
  onAttachmentsChange: (taskId: string, attachments: WAttachment[]) => void;
}) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const attachments = t.attachments || [];
  const filesLocked = attachmentsReadOnly ?? readOnly;

  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const timing = useMemo(() => {
    void nowTick;
    if (t.timing && t.statusChangedAt) {
      return computeTaskTiming(
        {
          status: t.status,
          statusChangedAt: new Date(t.statusChangedAt),
          cycleStartedAt: new Date(t.cycleStartedAt || t.createdAt || t.statusChangedAt),
          startedAt: t.startedAt ? new Date(t.startedAt) : null,
          completedAt: t.completedAt ? new Date(t.completedAt) : null,
          firstBlockedAt: t.firstBlockedAt ? new Date(t.firstBlockedAt) : null,
          todoMs: t.todoMs ?? 0,
          inProgressMs: t.inProgressMs ?? 0,
          blockedMs: t.blockedMs ?? 0,
          createdAt: new Date(t.createdAt || t.statusChangedAt),
        },
        new Date(nowTick)
      );
    }
    return t.timing || null;
  }, [t, nowTick]);

  const uploadFiles = async (list: FileList | null) => {
    if (!list?.length || filesLocked) return;
    if (attachments.length + list.length > MAX_ATTACHMENTS_PER_TASK) {
      window.alert(`Maximum ${MAX_ATTACHMENTS_PER_TASK} files per task`);
      return;
    }
    for (const file of Array.from(list)) {
      if (file.size > MAX_ATTACHMENT_BYTES) {
        window.alert(`“${file.name}” is larger than 25 MB`);
        return;
      }
    }
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("taskId", t.id);
      for (const file of Array.from(list)) fd.append("files", file);
      const res = await fetch(attachmentBase, { method: "POST", body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Upload failed");
      const next = [...attachments, ...((data.attachments || []) as WAttachment[])];
      onAttachmentsChange(t.id, next);
    } catch (e) {
      window.alert(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const removeAttachment = async (id: string) => {
    if (filesLocked) return;
    if (!window.confirm("Remove this attachment?")) return;
    const res = await fetch(`${attachmentBase}?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    if (!res.ok) {
      window.alert("Could not remove attachment");
      return;
    }
    onAttachmentsChange(
      t.id,
      attachments.filter((a) => a.id !== id)
    );
  };

  return (
    <div className={`${ui.card} border rounded-xl p-3 space-y-2 ${ui.cardHover} transition-colors`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-sm font-medium leading-snug break-words">{t.title}</p>
          {t.project?.source === "team_progress" && t.project.name ? (
            <p
              title={t.project.name}
              className={`text-[11px] truncate ${isDark ? "text-white/45" : "text-slate-500"}`}
            >
              {t.project.name}
            </p>
          ) : null}
        </div>
        <div className="flex flex-col items-end gap-1 shrink-0">
          <span className={`text-[10px] uppercase tracking-wide px-1.5 py-0.5 rounded ${statusChip(t.status, isDark)}`}>
            {STATUS_LABEL[t.status]}
          </span>
          <span
            className={`text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-md border ${priorityChip(t.priority, isDark)}`}
          >
            {t.priority || "medium"}
          </span>
        </div>
      </div>
      {t.description ? <p className={`${ui.muted} text-xs leading-relaxed line-clamp-3 break-words`}>{t.description}</p> : null}
      {t.workLink ? (
        <a
          href={t.workLink}
          target="_blank"
          rel="noopener noreferrer"
          className={`inline-flex items-center gap-1.5 text-xs font-medium break-all ${ui.link}`}
          title={t.workLink}
        >
          <svg className="w-3.5 h-3.5 shrink-0 opacity-80" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
          </svg>
          <span className="truncate max-w-[220px]">{workLinkLabel(t.workLink)}</span>
        </a>
      ) : null}
      {timing ? (
        <div className="space-y-1.5">
          <p className={`text-[10px] font-medium ${ui.faint}`}>Time on this task</p>
          <div className="grid grid-cols-3 gap-1.5">
            <TimingMeter
              label="To do → Done"
              value={formatDuration(timing.elapsedMs)}
              hint={
                timing.completedAt || t.status === "done"
                  ? "Total time from To do until Done"
                  : "Running time from To do until Done"
              }
              tone="total"
              isDark={isDark}
            />
            <TimingMeter
              label="In progress"
              value={formatDuration(timing.activeMs)}
              hint="Time spent while In progress"
              tone="work"
              isDark={isDark}
            />
            <TimingMeter
              label="On hold"
              value={formatDuration(timing.blockedTotalMs)}
              hint="How long this task stayed On hold"
              tone="hold"
              isDark={isDark}
            />
          </div>
        </div>
      ) : null}

      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <p className={`text-[10px] font-medium ${ui.faint}`}>
            Attachments{attachments.length ? ` (${attachments.length})` : ""}
          </p>
          {!filesLocked ? (
            <>
              <input
                ref={fileRef}
                type="file"
                multiple
                className="hidden"
                onChange={(e) => void uploadFiles(e.target.files)}
              />
              <button
                type="button"
                disabled={uploading || attachments.length >= MAX_ATTACHMENTS_PER_TASK}
                onClick={() => fileRef.current?.click()}
                className={`text-[10px] ${ui.link} disabled:opacity-50`}
              >
                {uploading ? "Uploading…" : "Add files"}
              </button>
            </>
          ) : null}
        </div>
        {attachments.length > 0 ? (
          <ul className="space-y-1">
            {attachments.map((a) => (
              <li
                key={a.id}
                className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 ${
                  isDark ? "border-white/10 bg-white/[0.03]" : "border-slate-200 bg-slate-50"
                }`}
              >
                <span className="min-w-0 flex-1 text-[11px] truncate" title={a.fileName}>
                  {a.fileName}
                </span>
                <span className={`text-[10px] shrink-0 tabular-nums ${ui.faint}`}>{formatFileSize(a.sizeBytes)}</span>
                <a
                  href={`${attachmentBase}?id=${encodeURIComponent(a.id)}&open=1`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`text-[10px] ${ui.link} shrink-0`}
                >
                  Open
                </a>
                <a
                  href={`${attachmentBase}?id=${encodeURIComponent(a.id)}`}
                  download={a.fileName}
                  className={`text-[10px] ${ui.link} shrink-0`}
                >
                  Download
                </a>
                {!filesLocked ? (
                  <button
                    type="button"
                    onClick={() => void removeAttachment(a.id)}
                    className="text-[10px] text-red-500/80 hover:underline shrink-0"
                  >
                    Remove
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className={`text-[11px] ${ui.faint}`}>No files yet. PDF, Word, images, and other types welcome.</p>
        )}
      </div>

      <div className={`flex flex-wrap items-center gap-2 text-[11px] ${ui.muted}`}>
        {showDate ? <span>{t.workDate}</span> : null}
        {t.createdBy && t.createdById !== user.id ? <span>from {t.createdBy.name}</span> : null}
        {!readOnly ? (
          <button
            type="button"
            onClick={() => setDetailsOpen((v) => !v)}
            className={`text-[10px] ${ui.link} ml-auto`}
          >
            {detailsOpen ? "Hide" : "Date / project"}
          </button>
        ) : null}
      </div>
      {!readOnly && detailsOpen ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div>
            <label className={`block ${ui.faint} text-[10px] mb-1`}>Work date</label>
            <input
              type="date"
              className={ui.input}
              value={t.workDate}
              onChange={(e) => {
                if (e.target.value) onPatch(t.id, { workDate: e.target.value });
              }}
            />
          </div>
          <div>
            <label className={`block ${ui.faint} text-[10px] mb-1`}>Assign to</label>
            <select className={ui.input} value={t.assignedToId} onChange={(e) => onPatch(t.id, { assignedToId: e.target.value })}>
              {(staff.length ? staff : [user]).map((s) => (
                <option key={s.id} value={s.id} className={ui.option}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className={`block ${ui.faint} text-[10px] mb-1`}>Project</label>
            <select
              className={ui.input}
              value={t.projectId || ""}
              onChange={(e) => {
                if (e.target.value) onPatch(t.id, { projectId: e.target.value });
              }}
              disabled={projects.length === 0}
            >
              {!t.projectId ? (
                <option value="" className={ui.option}>
                  Select project
                </option>
              ) : null}
              {projects.map((p) => (
                <option key={p.id} value={p.id} className={ui.option}>
                  {p.projectName}
                </option>
              ))}
              {t.projectId &&
              !projects.some((p) => p.id === t.projectId) &&
              t.project?.source === "team_progress" &&
              t.project ? (
                <option value={t.projectId} className={ui.option}>
                  {t.project.name}
                </option>
              ) : null}
            </select>
          </div>
        </div>
      ) : null}
      {!readOnly ? (
      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
        <select
          className={`${ui.input} text-[11px] py-1.5 sm:hidden grow min-w-0`}
          value={t.status}
          aria-label="Status"
          onChange={(e) => onPatch(t.id, { status: e.target.value })}
        >
          {COLUMNS.map((s) => (
            <option key={s} value={s} className={ui.option}>
              {STATUS_LABEL[s]}
            </option>
          ))}
        </select>
        <div className="hidden sm:flex flex-wrap gap-1.5">
          {COLUMNS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => onPatch(t.id, { status: s })}
              className={`text-[10px] px-2 py-1 rounded-md transition ${
                t.status === s ? ui.btnActive : `${ui.btnGhost}`
              }`}
            >
              {STATUS_LABEL[s]}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => onRemove(t.id)}
          className="text-[10px] px-2 py-1 rounded-md text-red-500/80 hover:bg-red-500/10 ml-auto shrink-0"
        >
          Delete
        </button>
      </div>
      ) : null}
    </div>
  );
});

export default function WorkflowApp({
  user,
  mode = "self",
  onClose,
}: {
  user: Staff;
  mode?: "self" | "admin-preview";
  onClose?: () => void;
}) {
  const preview = mode === "admin-preview";
  const attachmentBase = preview ? "/api/admin/workflow/attachments" : "/api/workflow/attachments";
  const workflowTheme = useWorkflowTheme();
  // Admin panel is light-only — never show dark theme inside admin preview.
  const isDark = preview ? false : workflowTheme.isDark;
  const toggle = workflowTheme.toggle;
  const themeReady = preview ? true : workflowTheme.ready;
  const ui = workflowUi(isDark);
  const titleRef = useRef<HTMLInputElement>(null);
  const [date, setDate] = useState(todayKey());
  const [tab, setTab] = useState<"board" | "inbox">("board");
  const [focusCol, setFocusCol] = useState<WTask["status"]>("todo");
  const [tasks, setTasks] = useState<WTask[]>([]);
  const [inbox, setInbox] = useState<WTask[]>([]);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [projects, setProjects] = useState<WProject[]>([]);
  const [projectFilter, setProjectFilter] = useState<string>("all");
  const [monthDays, setMonthDays] = useState<Record<string, { percent: number | null; total: number }>>({});
  const [cursor, setCursor] = useState(() => {
    const [y, m] = todayKey().split("-").map(Number);
    return { year: y, month: m };
  });
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [form, setForm] = useState({
    title: "",
    description: "",
    workLink: "",
    priority: "medium",
    assignedToId: user.id,
    projectId: "",
  });
  const [pendingFiles, setPendingFiles] = useState<PendingFile[]>([]);
  const createFileRef = useRef<HTMLInputElement>(null);
  const pendingFilesRef = useRef<PendingFile[]>([]);
  const stampRef = useRef("");
  const dateRef = useRef(date);
  const cursorRef = useRef(cursor);
  const boardSeq = useRef(0);
  const calSeq = useRef(0);
  const knownInboxIds = useRef<Set<string> | null>(null);
  const tabRef = useRef(tab);
  const projectIdRef = useRef("");
  const [inboxPulse, setInboxPulse] = useState(false);
  const seenStorageKey = `vyntech-workflow-inbox-seen:${user.id}`;
  const [seenInboxIds, setSeenInboxIds] = useState<Set<string>>(() => {
    if (typeof window === "undefined") return new Set();
    try {
      const raw = localStorage.getItem(`vyntech-workflow-inbox-seen:${user.id}`);
      if (!raw) return new Set();
      const arr = JSON.parse(raw) as string[];
      return new Set(Array.isArray(arr) ? arr : []);
    } catch {
      return new Set();
    }
  });
  pendingFilesRef.current = pendingFiles;
  dateRef.current = date;
  cursorRef.current = cursor;
  tabRef.current = tab;
  projectIdRef.current = form.projectId;

  useEffect(() => {
    return () => {
      for (const item of pendingFilesRef.current) {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      }
    };
  }, []);

  const clearPendingFiles = () => {
    for (const item of pendingFilesRef.current) {
      if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
    }
    setPendingFiles([]);
    if (createFileRef.current) createFileRef.current.value = "";
  };

  const addPendingFiles = (list: FileList | File[]) => {
    const incoming = Array.from(list);
    if (!incoming.length) return;
    setPendingFiles((prev) => {
      const room = Math.max(0, MAX_ATTACHMENTS_PER_TASK - prev.length);
      const next = incoming.slice(0, room).map((file) => ({
        id: `${file.name}-${file.size}-${file.lastModified}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        previewUrl: file.type.startsWith("image/") ? URL.createObjectURL(file) : null,
      }));
      return [...prev, ...next];
    });
  };

  const removePendingFile = (id: string) => {
    setPendingFiles((prev) => {
      const target = prev.find((p) => p.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((p) => p.id !== id);
    });
  };

  const fileExtLabel = (name: string) => {
    const ext = name.includes(".") ? name.split(".").pop()!.toUpperCase() : "FILE";
    return ext.slice(0, 5);
  };

  const unreadCount = useMemo(
    () => inbox.filter((t) => !seenInboxIds.has(t.id)).length,
    [inbox, seenInboxIds]
  );

  const markInboxSeen = useCallback(
    (list: WTask[]) => {
      if (list.length === 0) return;
      setSeenInboxIds((prev) => {
        const next = new Set(prev);
        for (const t of list) next.add(t.id);
        try {
          localStorage.setItem(seenStorageKey, JSON.stringify(Array.from(next)));
        } catch {
          /* ignore */
        }
        return next;
      });
    },
    [seenStorageKey]
  );

  const openInbox = useCallback(() => {
    setTab("inbox");
    setInboxPulse(false);
    markInboxSeen(inbox);
  }, [inbox, markInboxSeen]);

  const logoutOnceRef = useRef(false);
  const forceLogout = useCallback(async () => {
    if (preview || logoutOnceRef.current) return;
    logoutOnceRef.current = true;
    try {
      await fetch("/api/workflow/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ step: "logout" }),
      });
    } finally {
      window.location.reload();
    }
  }, [preview]);

  const handleAuth = useCallback(
    async (res: Response) => {
      if (preview) return true;
      if (res.status === 401) {
        await forceLogout();
        return false;
      }
      return true;
    },
    [forceLogout, preview]
  );

  const loadStaff = useCallback(async (projectId?: string) => {
    const staffUrl = preview
      ? "/api/admin/staff"
      : projectId
        ? `/api/workflow/staff?projectId=${encodeURIComponent(projectId)}`
        : "/api/workflow/staff";
    const res = await fetch(staffUrl, { cache: "no-store" });
    if (!(await handleAuth(res))) return false;
    if (!res.ok) return false;
    const data = await res.json();
    const list = (data.staff || []) as Array<Staff & { isActive?: boolean }>;
    setStaff(preview ? list.filter((s) => s.isActive !== false) : list);
    return true;
  }, [handleAuth, preview]);

  const loadProjects = useCallback(async () => {
    const url = preview
      ? `/api/admin/workflow/employee/projects?staffId=${encodeURIComponent(user.id)}`
      : "/api/workflow/projects";
    const res = await fetch(url, { cache: "no-store" });
    if (!(await handleAuth(res))) return false;
    if (!res.ok) return false;
    const data = await res.json().catch(() => ({}));
    const list = (data.projects || []) as WProject[];
    setProjects(list);
    setForm((prev) => {
      if (prev.projectId && list.some((p) => p.id === prev.projectId)) return prev;
      if (list.length === 1) return { ...prev, projectId: list[0].id };
      return { ...prev, projectId: "" };
    });
    setProjectFilter((prev) => {
      if (prev === "all") return prev;
      return list.some((p) => p.id === prev) ? prev : "all";
    });
    return true;
  }, [handleAuth, preview, user.id]);

  const loadBoard = useCallback(
    async (d: string) => {
      const seq = ++boardSeq.current;
      const url = preview
        ? `/api/admin/workflow/employee/tasks?staffId=${encodeURIComponent(user.id)}&date=${encodeURIComponent(d)}`
        : `/api/workflow/tasks?date=${encodeURIComponent(d)}`;
      const res = await fetch(url, { cache: "no-store" });
      if (!(await handleAuth(res))) return false;
      if (!res.ok) return false;
      const data = await res.json();
      if (seq !== boardSeq.current || d !== dateRef.current) return true;
      setTasks(data.tasks || []);
      return true;
    },
    [handleAuth, preview, user.id]
  );

  const loadInbox = useCallback(async () => {
    const url = preview
      ? `/api/admin/workflow/employee/tasks?staffId=${encodeURIComponent(user.id)}&inbox=1`
      : "/api/workflow/tasks?inbox=1";
    const res = await fetch(url, { cache: "no-store" });
    if (!(await handleAuth(res))) return false;
    if (!res.ok) return false;
    const data = await res.json();
    const next = (data.tasks || []) as WTask[];

    if (!preview) {
      if (knownInboxIds.current === null) {
        knownInboxIds.current = new Set(next.map((t) => t.id));
      } else {
        const fresh = next.filter((t) => !knownInboxIds.current!.has(t.id));
        if (fresh.length > 0) {
          const first = fresh[0];
          const from = first.createdBy?.name || "teammate";
          setMessage(
            fresh.length === 1
              ? `New task from ${from}: “${first.title}”`
              : `${fresh.length} new tasks in Inbox (latest from ${from})`
          );
          if (tabRef.current !== "inbox") setInboxPulse(true);
        }
        knownInboxIds.current = new Set(next.map((t) => t.id));
      }
    }

    setInbox(next);
    return true;
  }, [handleAuth, preview, user.id]);

  const loadCalendar = useCallback(
    async (year: number, month: number) => {
      const seq = ++calSeq.current;
      const url = preview
        ? `/api/admin/workflow/employee/calendar?staffId=${encodeURIComponent(user.id)}&year=${year}&month=${month}`
        : `/api/workflow/calendar?year=${year}&month=${month}`;
      const res = await fetch(url, { cache: "no-store" });
      if (!(await handleAuth(res))) return false;
      if (!res.ok) return false;
      const data = await res.json();
      if (seq !== calSeq.current || year !== cursorRef.current.year || month !== cursorRef.current.month) return true;
      setMonthDays(data.days || {});
      return true;
    },
    [handleAuth, preview, user.id]
  );

  const refreshAll = useCallback(async () => {
    const d = dateRef.current;
    const c = cursorRef.current;
    const results = await Promise.all([
      loadBoard(d),
      loadInbox(),
      loadCalendar(c.year, c.month),
      loadStaff(projectIdRef.current || undefined),
      loadProjects(),
    ]);
    return results.every(Boolean);
  }, [loadBoard, loadInbox, loadCalendar, loadStaff, loadProjects]);

  const checkSync = useCallback(async () => {
    const res = await fetch(preview ? "/api/admin/workflow/sync" : "/api/workflow/sync", { cache: "no-store" });
    if (!(await handleAuth(res))) return;
    if (!res.ok) return;
    const data = await res.json();
    const next = String(data.stamp || "");
    if (!next || next === stampRef.current) return;
    const ok = await refreshAll();
    if (ok) stampRef.current = next;
  }, [handleAuth, refreshAll, preview]);

  useLivePoll(checkSync, { intervalMs: 3000, enabled: true });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      await refreshAll();
      if (!cancelled) setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshAll]);

  useEffect(() => {
    void loadBoard(date);
    const [y, m] = date.split("-").map(Number);
    setCursor((c) => (c.year === y && c.month === m ? c : { year: y, month: m }));
  }, [date, loadBoard]);

  useEffect(() => {
    void loadCalendar(cursor.year, cursor.month);
  }, [cursor.year, cursor.month, loadCalendar]);

  useEffect(() => {
    if (tab === "inbox") {
      markInboxSeen(inbox);
      setInboxPulse(false);
    }
  }, [tab, inbox, markInboxSeen]);

  useEffect(() => {
    if (!message) return;
    const t = window.setTimeout(() => setMessage(""), 2800);
    return () => window.clearTimeout(t);
  }, [message]);

  const logout = async () => {
    await forceLogout();
  };

  const syncAttachments = useCallback((taskId: string, attachments: WAttachment[]) => {
    setTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, attachments } : t)));
    setInbox((prev) => prev.map((t) => (t.id === taskId ? { ...t, attachments } : t)));
  }, []);

  const createTask = async () => {
    if (preview) return;
    if (saving) return;
    if (!form.projectId) {
      setMessage(
        projects.length === 0
          ? "Ask admin to add a Team Progress project first"
          : "Select a project"
      );
      return;
    }
    if (!form.title.trim()) {
      setMessage("Task title is required");
      titleRef.current?.focus();
      return;
    }
    const selectedProject = projects.find((item) => item.id === form.projectId);
    const seoBoard = selectedProject?.source === "seo";
    if (!form.workLink.trim() && !seoBoard) {
      setMessage("Work link is required");
      return;
    }
    for (const item of pendingFiles) {
      if (item.file.size > MAX_ATTACHMENT_BYTES) {
        setMessage(`“${item.file.name}” is larger than 25 MB`);
        return;
      }
    }
    if (pendingFiles.length > MAX_ATTACHMENTS_PER_TASK) {
      setMessage(`Maximum ${MAX_ATTACHMENTS_PER_TASK} attachments per task`);
      return;
    }
    setSaving(true);
    setMessage("");
    const keptProjectId = form.projectId;
    try {
      let res: Response;
      if (pendingFiles.length > 0) {
        const fd = new FormData();
        fd.append("title", form.title.trim());
        fd.append("description", form.description || "");
        fd.append("workLink", form.workLink.trim());
        fd.append("priority", form.priority);
        fd.append("assignedToId", form.assignedToId);
        fd.append("projectId", form.projectId);
        fd.append("workDate", date);
        for (const item of pendingFiles) fd.append("files", item.file);
        res = await fetch("/api/workflow/tasks", { method: "POST", body: fd });
      } else {
        res = await fetch("/api/workflow/tasks", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...form, workDate: date }),
        });
      }
      if (!(await handleAuth(res))) return;
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not create task");
      const task = data.task as WTask | undefined;
      if (task) {
        if (task.workDate === date && (task.assignedToId === user.id || task.createdById === user.id || user.role === "team_lead")) {
          setTasks((prev) => [task, ...prev.filter((x) => x.id !== task.id)]);
        }
        if (inboxKeep(task, user.id)) {
          setInbox((prev) => [task, ...prev.filter((x) => x.id !== task.id)]);
        }
      }
      setForm({
        title: "",
        description: "",
        workLink: "",
        priority: "medium",
        assignedToId: user.id,
        projectId: keptProjectId,
      });
      clearPendingFiles();
      const ok = await refreshAll();
      if (ok) stampRef.current = "";
      const attached = task?.attachments?.length || 0;
      setMessage(
        attached > 0
          ? `Task created with ${attached} file${attached === 1 ? "" : "s"}`
          : "Task created"
      );
      titleRef.current?.focus();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Could not create task");
    } finally {
      setSaving(false);
    }
  };

  const patch = async (id: string, body: Record<string, unknown>) => {
    if (preview) return;
    if (typeof body.status === "string" && COLUMNS.includes(body.status as WTask["status"])) {
      setFocusCol(body.status as WTask["status"]);
    }
    // Optimistic status / project for snappy UI; server task replaces with accurate timing
    if (typeof body.status === "string" || typeof body.projectId === "string") {
      const proj =
        typeof body.projectId === "string"
          ? projects.find((p) => p.id === body.projectId)
          : undefined;
      setTasks((prev) =>
        prev.map((t) =>
          t.id === id
            ? {
                ...t,
                ...(typeof body.status === "string"
                  ? { status: body.status as WTask["status"] }
                  : null),
                ...(typeof body.projectId === "string"
                  ? {
                      projectId: body.projectId,
                      project: proj
                        ? { id: proj.id, name: proj.projectName }
                        : t.project,
                    }
                  : null),
              }
            : t
        )
      );
      setInbox((prev) =>
        prev
          .map((t) =>
            t.id === id
              ? {
                  ...t,
                  ...(typeof body.status === "string"
                    ? { status: body.status as WTask["status"] }
                    : null),
                  ...(typeof body.projectId === "string"
                    ? {
                        projectId: body.projectId,
                        project: proj
                          ? { id: proj.id, name: proj.projectName }
                          : t.project,
                      }
                    : null),
                }
              : t
          )
          .filter((t) => inboxKeep(t, user.id))
      );
    }
    const res = await fetch("/api/workflow/tasks", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, ...body }),
    });
    if (!(await handleAuth(res))) return;
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.task) {
      const next = data.task as WTask;
      setTasks((prev) => prev.map((t) => (t.id === id ? next : t)));
      setInbox((prev) =>
        prev
          .map((t) => (t.id === id ? next : t))
          .filter((t) => inboxKeep(t, user.id))
      );
    }
    const ok = await refreshAll();
    if (ok) stampRef.current = "";
    if (!res.ok) setMessage("Update failed, refreshed");
  };

  const remove = async (id: string) => {
    if (preview) return;
    if (!confirm("Delete this task?")) return;
    const prevTasks = tasks;
    const prevInbox = inbox;
    setTasks((prev) => prev.filter((t) => t.id !== id));
    setInbox((prev) => prev.filter((t) => t.id !== id));
    const res = await fetch(`/api/workflow/tasks?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    if (!(await handleAuth(res))) return;
    if (!res.ok) {
      setTasks(prevTasks);
      setInbox(prevInbox);
      setMessage("Could not delete task");
      return;
    }
    const ok = await refreshAll();
    if (ok) stampRef.current = "";
  };

  const daysInMonth = new Date(cursor.year, cursor.month, 0).getDate();
  const firstDow = new Date(cursor.year, cursor.month - 1, 1).getDay();
  const cells = useMemo(() => {
    const list: (string | null)[] = [];
    for (let i = 0; i < firstDow; i++) list.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      list.push(`${cursor.year}-${String(cursor.month).padStart(2, "0")}-${String(d).padStart(2, "0")}`);
    }
    return list;
  }, [cursor.year, cursor.month, daysInMonth, firstDow]);

  const mine = useMemo(() => {
    const assigned = tasks.filter((t) => t.assignedToId === user.id);
    if (projectFilter === "all") return assigned;
    return assigned.filter((t) => t.projectId === projectFilter);
  }, [tasks, user.id, projectFilter]);
  const created = useMemo(() => {
    const list = tasks.filter((t) => t.createdById === user.id && t.assignedToId !== user.id);
    if (projectFilter === "all") return list;
    return list.filter((t) => t.projectId === projectFilter);
  }, [tasks, user.id, projectFilter]);
  const teamSeo = useMemo(() => {
    if (user.role !== "team_lead") return [];
    const list = tasks.filter(
      (t) => t.project?.source === "seo" && t.assignedToId !== user.id && t.createdById !== user.id
    );
    if (projectFilter === "all") return list;
    return list.filter((t) => t.projectId === projectFilter);
  }, [tasks, user.id, user.role, projectFilter]);
  const byColumn = useMemo(() => {
    const map: Record<WTask["status"], WTask[]> = {
      todo: [],
      in_progress: [],
      done: [],
      blocked: [],
    };
    for (const t of mine) {
      if (map[t.status]) map[t.status].push(t);
      else map.todo.push(t);
    }
    return map;
  }, [mine]);
  const done = byColumn.done.length;
  const percent = mine.length ? Math.round((done / mine.length) * 100) : null;

  if (!themeReady) {
    return (
      <div className={`min-h-screen flex items-center justify-center text-sm ${ui.page} ${ui.muted}`}>
        Loading…
      </div>
    );
  }

  return (
    <div
      className={`${
        preview ? "h-full overflow-hidden" : "min-h-screen xl:h-screen xl:overflow-hidden"
      } flex flex-col transition-colors duration-300 ${ui.page}`}
    >
      <header className={`shrink-0 z-30 backdrop-blur-xl border-b px-5 lg:px-8 py-3 ${ui.header}`}>
        <div className="flex items-center justify-between gap-4 w-full">
          <div className="flex items-center gap-4">
            <VynTechLogo className="scale-90 cursor-default" darkText={!isDark} />
            <div className="hidden sm:block">
              <p className="text-sm font-semibold">Daily Progress</p>
              <p className={`text-[11px] ${ui.muted}`}>
                {preview ? `Admin view · ${user.name}` : `Workflow, ${user.name}`}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {preview ? (
              <span
                className={`text-[11px] px-2 py-1 rounded-full border ${
                  isDark
                    ? "border-white/30 text-white/80 bg-white/10"
                    : "border-slate-300 text-slate-800 bg-slate-100"
                }`}
              >
                View only
              </span>
            ) : (
              <span
                className={`hidden sm:inline-flex items-center gap-1.5 text-[11px] px-2 py-1 rounded-full border ${
                  isDark
                    ? "border-emerald-500/40 text-emerald-300 bg-emerald-500/10"
                    : "border-emerald-500/40 text-emerald-700 bg-emerald-50"
                }`}
                title="Live sync, new tasks appear automatically"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                Live
              </span>
            )}
            <span className={`hidden md:inline text-xs ${ui.muted}`}>{user.email}</span>
            {!preview ? (
              <button
                type="button"
                onClick={toggle}
                title={isDark ? "Switch to light theme" : "Switch to dark theme"}
                className={`px-3 py-1.5 text-xs rounded-lg border transition ${ui.btnGhost}`}
              >
                {isDark ? "Light" : "Dark"}
              </button>
            ) : null}
            {preview ? (
              <button
                type="button"
                onClick={() => onClose?.()}
                className={`px-3 py-1.5 text-xs rounded-lg border transition ${ui.btnGhost}`}
              >
                Close
              </button>
            ) : (
              <button onClick={logout} className={`px-3 py-1.5 text-xs rounded-lg border transition ${ui.btnGhost}`}>
                Logout
              </button>
            )}
          </div>
        </div>
      </header>

      {!preview && user.role === "team_lead" ? (
        <div className="shrink-0 px-3 sm:px-4 lg:px-5 pt-3">
          <SeoLeadPanel />
        </div>
      ) : null}

      <div
        className={`flex-1 min-h-0 grid grid-cols-1 gap-3 sm:gap-4 p-3 sm:p-4 lg:p-5 xl:overflow-hidden overflow-y-auto ${
          preview
            ? "xl:grid-cols-[minmax(240px,280px)_minmax(0,1fr)]"
            : "xl:grid-cols-[minmax(240px,280px)_minmax(0,1fr)_minmax(260px,320px)]"
        }`}
      >
        <aside className="min-h-0 flex flex-col gap-3 sm:gap-4 xl:overflow-y-auto order-2 xl:order-1">
          <div className={`${ui.card} border rounded-xl p-3 sm:p-4`}>
            <div className="flex items-center justify-between mb-3">
              <button
                className={`${ui.muted} hover:opacity-100 text-lg px-2 rounded-md ${ui.btnGhost}`}
                onClick={() =>
                  setCursor((c) => (c.month === 1 ? { year: c.year - 1, month: 12 } : { year: c.year, month: c.month - 1 }))
                }
              >
                ‹
              </button>
              <p className="text-sm font-medium">
                {new Date(cursor.year, cursor.month - 1, 1).toLocaleString("en-CA", { month: "long", year: "numeric" })}
              </p>
              <button
                className={`${ui.muted} text-lg px-2 rounded-md ${ui.btnGhost}`}
                onClick={() =>
                  setCursor((c) => (c.month === 12 ? { year: c.year + 1, month: 1 } : { year: c.year, month: c.month + 1 }))
                }
              >
                ›
              </button>
            </div>
            <div className={`grid grid-cols-7 gap-1 text-[10px] ${ui.faint} mb-1`}>
              {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
                <div key={i} className="text-center">
                  {d}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {cells.map((key, i) =>
                key ? (
                  <button
                    key={key}
                    type="button"
                    title={formatDay(key)}
                    onClick={() => {
                      setDate(key);
                      setTab("board");
                    }}
                    className={`h-9 sm:h-10 rounded-md text-[11px] border ${cellClass(
                      monthDays[key]?.percent ?? null,
                      isDark
                    )} ${date === key ? ui.ringDay : ""} ${isWeekendKey(key) ? "opacity-70" : ""}`}
                  >
                    {Number(key.slice(8))}
                    {monthDays[key]?.total ? (
                      <span className={`block text-[8px] leading-none ${ui.muted}`}>{monthDays[key].total}</span>
                    ) : null}
                  </button>
                ) : (
                  <div key={`e-${i}`} />
                )
              )}
            </div>
          </div>

          <div className={`${ui.dayPanel} rounded-xl p-3 sm:p-4 text-sm space-y-2`}>
            <p className={`text-xs uppercase tracking-wide ${ui.muted}`}>Selected day</p>
            <p className="font-semibold leading-snug text-sm sm:text-base">{formatDay(date)}</p>
            <div className={`h-2 rounded-full overflow-hidden ${ui.progress}`}>
              <div
                className={`h-full rounded-full ${ui.progressFill} transition-all duration-500`}
                style={{ width: `${percent ?? 0}%` }}
              />
            </div>
            <p className={`${ui.dayStat} text-lg font-bold`}>{percent === null ? "No tasks yet" : `${percent}%`}</p>
            <p className={`text-xs ${ui.muted}`}>
              {done}/{mine.length} assigned complete
            </p>
          </div>
        </aside>

        <section className="min-h-0 min-w-0 flex flex-col gap-3 xl:overflow-hidden order-1 xl:order-2">
          {message ? (
            <div
              className={`shrink-0 rounded-lg px-3 py-2.5 text-sm border ${
                message.startsWith("New task") || message.includes("new tasks in Inbox")
                  ? isDark
                    ? "bg-white/10 border-white/25 text-white"
                    : "bg-slate-900 text-white border-slate-900"
                  : `${ui.card} border`
              }`}
            >
              {message}
              {(message.startsWith("New task") || message.includes("new tasks in Inbox")) && tab !== "inbox" ? (
                <button
                  type="button"
                  className="ml-2 underline font-medium"
                  onClick={() => {
                    openInbox();
                  }}
                >
                  Open Inbox
                </button>
              ) : null}
            </div>
          ) : null}

          <div className="flex flex-wrap gap-2 items-center shrink-0 pt-0.5">
            <button
              onClick={() => setTab("board")}
              className={`px-3 py-2 text-sm rounded-lg transition ${tab === "board" ? ui.btnActive : ui.navIdle}`}
            >
              Day board
            </button>
            <button
              onClick={openInbox}
              className={`relative px-3 py-2 text-sm rounded-lg transition ${
                tab === "inbox"
                  ? ui.btnActive
                  : unreadCount > 0
                    ? `${ui.navIdle} border-2 border-slate-900`
                    : ui.navIdle
              }`}
            >
              Inbox
              {unreadCount > 0 ? (
                <span
                  className={`ml-1.5 inline-flex min-w-[1.25rem] justify-center px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                    tab === "inbox" ? ui.badge : ui.badgeIdle
                  }`}
                >
                  {unreadCount}
                </span>
              ) : null}
            </button>
            <button onClick={() => setDate(todayKey())} className={`ml-auto px-3 py-2 text-xs rounded-lg border transition ${ui.btnGhost}`}>
              Today
            </button>
          </div>

          {tab === "board" ? (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <label className={`text-[11px] ${ui.muted}`} htmlFor="wf-project-filter">
                Project
              </label>
              <select
                id="wf-project-filter"
                className={`${ui.input} text-xs py-1.5 max-w-[min(100%,280px)]`}
                value={projectFilter}
                onChange={(e) => setProjectFilter(e.target.value)}
              >
                <option value="all" className={ui.option}>
                  All projects
                </option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id} className={ui.option}>
                    {p.projectName}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          {loading ? (
            <div className={`${ui.empty} border rounded-2xl flex-1 min-h-[240px] flex items-center justify-center ${ui.muted} text-sm`}>
              Loading board…
            </div>
          ) : tab === "inbox" ? (
            <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-1">
              {inbox.length === 0 ? (
                <div className={`${ui.empty} border rounded-2xl h-full min-h-[280px] flex items-center justify-center ${ui.muted} text-sm`}>
                  Inbox is clear. Assigned work from admin/teammates will land here live.
                </div>
              ) : (
                inbox.map((t) => (
                  <div key={t.id} className="space-y-1">
                    <button
                      type="button"
                      className={`text-[11px] ${ui.link}`}
                      onClick={() => {
                        setDate(t.workDate);
                        setTab("board");
                      }}
                    >
                      Open {formatDay(t.workDate)}
                    </button>
                    <TaskCard
                      t={t}
                      showDate
                      user={user}
                      staff={staff}
                      projects={projects}
                      ui={ui}
                      isDark={isDark}
                      readOnly={preview}
                      attachmentsReadOnly={false}
                      attachmentBase={attachmentBase}
                      onPatch={patch}
                      onRemove={remove}
                      onAttachmentsChange={syncAttachments}
                    />
                  </div>
                ))
              )}
            </div>
          ) : mine.length === 0 && created.length === 0 ? (
            <div className={`${ui.empty} border rounded-2xl flex-1 min-h-[220px] sm:min-h-[280px] flex flex-col items-center justify-center px-6 text-center space-y-3`}>
              <p className="font-medium text-lg">Nothing on this day yet</p>
              <p className={`text-sm ${ui.muted}`}>
                {preview ? "Pick another date on the calendar." : "Add a task, or pick another date on the calendar."}
              </p>
              {!preview ? (
                <button
                  type="button"
                  onClick={() => titleRef.current?.focus()}
                  className={`inline-flex px-4 py-2 rounded-lg text-sm ${ui.btnPrimary}`}
                >
                  Create a task
                </button>
              ) : null}
            </div>
          ) : (
            <div className="flex-1 min-h-0 flex flex-col gap-3 xl:overflow-hidden">
              {/* Phone / tablet: one status list at a time */}
              <div className="xl:hidden flex flex-col gap-2 min-h-[min(420px,62vh)] max-h-[70vh]">
                <div className="flex gap-1 overflow-x-auto pb-1 shrink-0 -mx-0.5 px-0.5">
                  {COLUMNS.map((col) => (
                    <button
                      key={col}
                      type="button"
                      onClick={() => setFocusCol(col)}
                      className={`shrink-0 px-2.5 py-1.5 rounded-lg text-[11px] font-medium whitespace-nowrap transition ${
                        focusCol === col ? ui.btnActive : ui.navIdle
                      }`}
                    >
                      {STATUS_LABEL[col]} ({byColumn[col].length})
                    </button>
                  ))}
                </div>
                <div className="flex-1 min-h-0 overflow-y-auto space-y-2 overscroll-contain pr-0.5">
                  {byColumn[focusCol].length === 0 ? (
                    <p className={`text-xs ${ui.faint} py-10 text-center`}>No tasks in {STATUS_LABEL[focusCol].toLowerCase()}</p>
                  ) : (
                    byColumn[focusCol].map((t) => (
                      <TaskCard
                        key={t.id}
                        t={t}
                        user={user}
                        staff={staff}
                        projects={projects}
                        ui={ui}
                        isDark={isDark}
                        readOnly={preview}
                        attachmentsReadOnly={false}
                        attachmentBase={attachmentBase}
                        onPatch={patch}
                        onRemove={remove}
                        onAttachmentsChange={syncAttachments}
                      />
                    ))
                  )}
                </div>
              </div>

              {/* Desktop: 4 scrolling columns */}
              <div className="hidden xl:grid flex-1 min-h-0 grid-cols-4 gap-3">
                {COLUMNS.map((col) => {
                  const list = byColumn[col];
                  return (
                    <div key={col} className={`${ui.card} border rounded-xl p-3 min-h-0 flex flex-col`}>
                      <div className="flex items-center justify-between mb-2 shrink-0">
                        <h3 className={`text-[11px] uppercase tracking-wide ${ui.muted}`}>{STATUS_LABEL[col]}</h3>
                        <span className={`text-[11px] ${ui.faint}`}>{list.length}</span>
                      </div>
                      <div className="flex-1 min-h-0 overflow-y-auto space-y-2 overscroll-contain pr-0.5">
                        {list.length === 0 ? (
                          <p className={`text-xs ${ui.faint} py-8 text-center`}>Empty</p>
                        ) : (
                          list.map((t) => (
                            <TaskCard
                              key={t.id}
                              t={t}
                              user={user}
                              staff={staff}
                              projects={projects}
                              ui={ui}
                              isDark={isDark}
                              readOnly={preview}
                              attachmentsReadOnly={false}
                              attachmentBase={attachmentBase}
                              onPatch={patch}
                              onRemove={remove}
                              onAttachmentsChange={syncAttachments}
                            />
                          ))
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {created.length > 0 && (
                <div className="shrink-0 max-h-40 sm:max-h-48 overflow-y-auto overscroll-contain border-t border-transparent pt-1">
                  <h3 className={`text-xs uppercase tracking-wide ${ui.muted} mb-2`}>Assigned to others ({created.length})</h3>
                  <div className="space-y-2">
                    {created.map((t) => (
                      <TaskCard
                        key={t.id}
                        t={t}
                        user={user}
                        staff={staff}
                        projects={projects}
                        ui={ui}
                        isDark={isDark}
                        readOnly={preview}
                        attachmentsReadOnly={false}
                        attachmentBase={attachmentBase}
                        onPatch={patch}
                        onRemove={remove}
                        onAttachmentsChange={syncAttachments}
                      />
                    ))}
                  </div>
                </div>
              )}

              {teamSeo.length > 0 && (
                <div className="shrink-0 max-h-40 sm:max-h-48 overflow-y-auto overscroll-contain border-t border-transparent pt-1">
                  <h3 className={`text-xs uppercase tracking-wide ${ui.muted} mb-2`}>Team SEO tasks ({teamSeo.length})</h3>
                  <div className="space-y-2">
                    {teamSeo.map((t) => (
                      <TaskCard
                        key={t.id}
                        t={t}
                        user={user}
                        staff={staff}
                        projects={projects}
                        ui={ui}
                        isDark={isDark}
                        readOnly={preview}
                        attachmentsReadOnly={false}
                        attachmentBase={attachmentBase}
                        onPatch={patch}
                        onRemove={remove}
                        onAttachmentsChange={syncAttachments}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        {!preview ? (
        <aside className={`${ui.card} border rounded-xl p-3 sm:p-4 space-y-3 min-h-0 xl:overflow-y-auto order-3`}>
          <h3 className="text-sm font-semibold">New task</h3>
          <div>
            <label className={`block ${ui.muted} text-xs mb-1`}>Project</label>
            <select
              className={ui.input}
              value={form.projectId}
              onChange={(e) => {
                const projectId = e.target.value;
                setForm({ ...form, projectId });
                void loadStaff(projectId);
              }}
              disabled={projects.length === 0}
            >
              <option value="" className={ui.option}>
                {projects.length === 0 ? "No Team Progress or SEO projects" : "Select project"}
              </option>
              {projects.map((p) => (
                <option key={p.id} value={p.id} className={ui.option}>
                  {p.projectName}
                </option>
              ))}
            </select>
            {projects.length === 0 ? (
              <p className={`${ui.faint} text-[11px] mt-1.5 leading-snug`}>
                Ask admin to add a Team Progress project first (Active projects panel).
              </p>
            ) : null}
          </div>
          <input
            ref={titleRef}
            className={ui.input}
            placeholder="What needs to be done?"
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void createTask();
              }
            }}
          />
          <textarea
            className={`${ui.input} min-h-[80px] resize-y`}
            placeholder="Notes (optional)"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
          />
          <div>
            <label className={`block ${ui.muted} text-xs mb-1`}>Work link</label>
            <input
              className={ui.input}
              type="url"
              inputMode="url"
              autoComplete="url"
              required={projects.find((item) => item.id === form.projectId)?.source !== "seo"}
              placeholder={projects.find((item) => item.id === form.projectId)?.source === "seo" ? "Optional for SEO work" : "https://vyntechsolutions.ca/about"}
              value={form.workLink}
              onChange={(e) => setForm({ ...form, workLink: e.target.value })}
            />
          </div>
          <div>
            <label className={`block ${ui.muted} text-xs mb-1`}>Work date</label>
            <input type="date" className={ui.input} value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
          </div>
          <div>
            <label className={`block ${ui.muted} text-xs mb-1`}>Priority</label>
            <select className={ui.input} value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
              <option value="low" className={ui.option}>
                Low
              </option>
              <option value="medium" className={ui.option}>
                Medium
              </option>
              <option value="high" className={ui.option}>
                High
              </option>
            </select>
          </div>
          <div>
            <label className={`block ${ui.muted} text-xs mb-1`}>Assign to</label>
            <select className={ui.input} value={form.assignedToId} onChange={(e) => setForm({ ...form, assignedToId: e.target.value })}>
              {(staff.length ? staff : [user]).map((s) => (
                <option key={s.id} value={s.id} className={ui.option}>
                  {s.name}
                  {s.id === user.id ? " (me)" : ""}
                </option>
              ))}
            </select>
          </div>
          <p className={`text-[11px] ${ui.faint}`}>Saves on the selected calendar day. Assigned teammates see it in Inbox live.</p>
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label className={`block ${ui.muted} text-xs`}>
                Attachments
                {pendingFiles.length > 0 ? (
                  <span className={`ml-1 font-medium ${ui.dayStat}`}>· {pendingFiles.length}</span>
                ) : null}
              </label>
              {pendingFiles.length > 0 ? (
                <button
                  type="button"
                  onClick={clearPendingFiles}
                  className={`text-[10px] ${ui.faint} hover:text-red-500`}
                >
                  Clear all
                </button>
              ) : null}
            </div>
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <label className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] cursor-pointer transition-colors ${
                isDark
                  ? "border-white/15 bg-white/[0.04] text-white/80 hover:bg-white/[0.07]"
                  : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
              }`}>
                <svg className="w-3.5 h-3.5 opacity-70" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
                </svg>
                Add files
                <input
                  ref={createFileRef}
                  type="file"
                  multiple
                  className="sr-only"
                  onChange={(e) => {
                    const list = e.target.files;
                    if (list?.length) addPendingFiles(list);
                    e.target.value = "";
                  }}
                />
              </label>
              <span className={`text-[10px] ${ui.faint}`}>Max 25 MB each · any type</span>
            </div>
            {pendingFiles.length > 0 ? (
              <ul className="space-y-1.5 mb-2">
                {pendingFiles.map((item) => (
                  <li
                    key={item.id}
                    className={`flex items-center gap-2.5 rounded-lg border pl-1.5 pr-2 py-1.5 ${
                      isDark ? "border-white/10 bg-white/[0.03]" : "border-slate-200 bg-slate-50"
                    }`}
                  >
                    <div
                      className={`w-10 h-10 shrink-0 rounded-md overflow-hidden flex items-center justify-center border ${
                        isDark ? "border-white/10 bg-white/[0.06]" : "border-slate-200 bg-white"
                      }`}
                    >
                      {item.previewUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={item.previewUrl} alt="" className="w-full h-full object-cover" />
                      ) : (
                        <span className={`text-[9px] font-semibold ${ui.dayStat}`}>{fileExtLabel(item.file.name)}</span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] truncate leading-snug" title={item.file.name}>
                        {item.file.name}
                      </p>
                      <p className={`text-[10px] tabular-nums mt-0.5 ${ui.faint}`}>{formatFileSize(item.file.size)}</p>
                    </div>
                    <button
                      type="button"
                      aria-label={`Remove ${item.file.name}`}
                      onClick={() => removePendingFile(item.id)}
                      className={`shrink-0 w-7 h-7 rounded-md flex items-center justify-center ${ui.faint} hover:text-red-500 hover:bg-red-500/10`}
                    >
                      <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className={`text-[11px] ${ui.faint} mb-2`}>Optional. PDF, Word, PNG, ZIP, and any other file type.</p>
            )}
          </div>
          <button
            type="button"
            disabled={saving || !form.projectId || projects.length === 0 || (projects.find((item) => item.id === form.projectId)?.source !== "seo" && !form.workLink.trim())}
            onClick={() => void createTask()}
            className={`w-full py-2.5 rounded-lg text-sm ${ui.btnPrimary}`}
          >
            {saving ? "Saving…" : "Create task"}
          </button>
        </aside>
        ) : null}
      </div>
    </div>
  );
}
