"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { heatmapTone, isWeekendKey, todayKey, formatDuration, formatFileSize, workLinkLabel } from "@/lib/workflow-progress";
import { useLivePoll } from "@/hooks/useLivePoll";
import WorkflowApp from "@/components/workflow/WorkflowApp";
import { MAX_ATTACHMENT_BYTES, MAX_ATTACHMENTS_PER_TASK } from "@/lib/workflow-attachments-limits";
import { WORKFLOW_PROJECT_STORAGE_KEY } from "@/components/admin/project-manager/types";

type StaffRow = { id: string; name: string; email: string; color: string; role: string; isActive?: boolean };
type Score = { total: number; done: number; percent: number | null };
type TaskAttachment = {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedBy?: { id: string; name: string } | null;
};
type Task = {
  id: string;
  title: string;
  description: string;
  workLink?: string;
  status: string;
  priority: string;
  projectId?: string | null;
  project?: { id: string; name: string; source?: string } | null;
  createdBy?: { name: string };
  attachments?: TaskAttachment[];
  timing?: {
    activeMs: number;
    blockedTotalMs: number;
    elapsedMs: number;
    timeToBlockedMs: number | null;
    cycleMs: number | null;
  };
};

type ProjectOption = {
  id: string;
  projectName: string;
  source?: "team_progress" | "project_manager";
  isActive?: boolean;
  openToday?: number;
  taskCount?: number;
};

type TodayByProject = {
  projectId: string | null;
  projectName: string;
  total: number;
  done: number;
  inProgress: number;
  todo: number;
  blocked: number;
  percent: number | null;
  people: { id: string; name: string; color: string }[];
  tasks: {
    id: string;
    title: string;
    status: string;
    priority: string;
    assigneeName: string;
    assigneeId: string;
  }[];
};

function cellClass(percent: number | null) {
  const tone = heatmapTone(percent);
  if (tone === "empty") return "tp-heat-empty bg-white/[0.04]";
  if (tone === "zero") return "tp-heat-zero bg-white/15";
  if (tone === "low") return "tp-heat-low bg-amber-500/45";
  if (tone === "mid") return "tp-heat-mid bg-[#0055FF]/55";
  return "tp-heat-full bg-emerald-500/55";
}

const STATUS_LABEL: Record<string, string> = {
  todo: "To do",
  in_progress: "In progress",
  done: "Done",
  blocked: "On hold",
};

function statusBadge(status: string) {
  const s = status.toLowerCase();
  if (s === "done") return "bg-emerald-100 text-emerald-800 border-emerald-300";
  if (s === "in_progress") return "bg-sky-100 text-sky-800 border-sky-300";
  if (s === "blocked") return "bg-amber-100 text-amber-900 border-amber-300";
  return "bg-slate-200 text-slate-800 border-slate-300";
}

function priorityBadge(priority: string) {
  const p = (priority || "medium").toLowerCase();
  if (p === "high") return "bg-red-100 text-red-800 border-red-300";
  if (p === "low") return "bg-slate-100 text-slate-700 border-slate-300";
  return "bg-amber-100 text-amber-900 border-amber-300";
}

function statusDot(status: string) {
  if (status === "done") return "bg-emerald-600";
  if (status === "in_progress") return "bg-sky-600 animate-pulse";
  if (status === "blocked") return "bg-amber-600";
  return "bg-slate-600";
}

type AssignPendingFile = { id: string; file: File; previewUrl: string | null };

type TeamProgressSectionProps = {
  /** Virtual Assistant: calendar / day board / PDF only — no assign, staff, boards write, or purge. */
  viewOnly?: boolean;
};

export default function TeamProgressSection({ viewOnly = false }: TeamProgressSectionProps) {
  const now = new Date();
  /** Session-backed lock so VA never sees write UI even if prop is missed. */
  const [roleViewOnly, setRoleViewOnly] = useState(viewOnly);
  const isViewOnly = viewOnly || roleViewOnly;
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [staffList, setStaffList] = useState<
    { id: string; name: string; email: string; role: string; isActive: boolean; color: string }[]
  >([]);
  const [overview, setOverview] = useState<{
    daysInMonth: number;
    staff: StaffRow[];
    grid: Record<string, Record<string, Score>>;
    todayStrip: (StaffRow & Score & { idle: boolean })[];
    teamToday: Score;
    todayKey?: string;
    todayByProject?: TodayByProject[];
  } | null>(null);
  const [expandedTodayProject, setExpandedTodayProject] = useState<string | null>(null);
  const [focusProjectId, setFocusProjectId] = useState<string | null>(null);
  const [selected, setSelected] = useState<{ staffId: string; date: string; name: string } | null>(null);
  const [previewStaff, setPreviewStaff] = useState<StaffRow | null>(null);
  const [dayTasks, setDayTasks] = useState<Task[]>([]);
  const [toast, setToast] = useState<{ text: string; kind: "success" | "error" | "info" } | null>(null);
  const [form, setForm] = useState({ name: "", email: "", password: "", role: "employee" });
  const [saving, setSaving] = useState(false);
  const [assigning, setAssigning] = useState(false);
  const [resetId, setResetId] = useState<string | null>(null);
  const [resetPassword, setResetPassword] = useState("");
  const [showCreatePassword, setShowCreatePassword] = useState(false);
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [taskForm, setTaskForm] = useState({
    title: "",
    description: "",
    workLink: "",
    assignedToId: "",
    workDate: todayKey(),
    priority: "medium",
    projectId: "",
  });
  const [projectOptions, setProjectOptions] = useState<ProjectOption[]>([]);
  const [runningProjects, setRunningProjects] = useState<ProjectOption[]>([]);
  const [teamBoards, setTeamBoards] = useState<ProjectOption[]>([]);
  const [newBoardName, setNewBoardName] = useState("");
  const [creatingBoard, setCreatingBoard] = useState(false);
  const [assignFiles, setAssignFiles] = useState<AssignPendingFile[]>([]);
  const assignFileRef = useRef<HTMLInputElement>(null);
  const assignFilesRef = useRef<AssignPendingFile[]>([]);
  const [reportMode, setReportMode] = useState<"day" | "range" | "month">("month");
  const [reportStaffId, setReportStaffId] = useState("");
  const [reportDate, setReportDate] = useState(todayKey());
  const [reportFrom, setReportFrom] = useState(todayKey());
  const [reportTo, setReportTo] = useState(todayKey());
  const [exporting, setExporting] = useState(false);
  const [purgeOpen, setPurgeOpen] = useState(false);
  const [purgeUnlocked, setPurgeUnlocked] = useState(false);
  const [purgeMode, setPurgeMode] = useState<"day" | "range" | "month">("month");
  const [purgeStaffId, setPurgeStaffId] = useState("");
  const [purgeDate, setPurgeDate] = useState(todayKey());
  const [purgeFrom, setPurgeFrom] = useState(todayKey());
  const [purgeTo, setPurgeTo] = useState(todayKey());
  const [purgeConfirmText, setPurgeConfirmText] = useState("");
  const [purging, setPurging] = useState(false);
  const stampRef = useRef("");
  const yearRef = useRef(year);
  const monthRef = useRef(month);
  const selectedRef = useRef(selected);
  const overviewSeq = useRef(0);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const employeePanelRef = useRef<HTMLDivElement | null>(null);
  yearRef.current = year;
  monthRef.current = month;
  selectedRef.current = selected;
  assignFilesRef.current = assignFiles;

  useEffect(() => {
    return () => {
      for (const item of assignFilesRef.current) {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      }
    };
  }, []);

  const fileExtLabel = (name: string) => {
    const ext = name.includes(".") ? name.split(".").pop()!.toUpperCase() : "FILE";
    return ext.slice(0, 5);
  };

  const clearAssignFiles = () => {
    for (const item of assignFilesRef.current) {
      if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
    }
    setAssignFiles([]);
    if (assignFileRef.current) assignFileRef.current.value = "";
  };

  const addAssignFiles = (list: FileList | File[]) => {
    const incoming = Array.from(list);
    if (!incoming.length) return;
    setAssignFiles((prev) => {
      const room = Math.max(0, MAX_ATTACHMENTS_PER_TASK - prev.length);
      const next = incoming.slice(0, room).map((file) => ({
        id: `${file.name}-${file.size}-${file.lastModified}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        previewUrl: file.type.startsWith("image/") ? URL.createObjectURL(file) : null,
      }));
      return [...prev, ...next];
    });
  };

  const removeAssignFile = (id: string) => {
    setAssignFiles((prev) => {
      const target = prev.find((p) => p.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((p) => p.id !== id);
    });
  };

  const showToast = useCallback((text: string, kind: "success" | "error" | "info" = "info") => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast({ text, kind });
    toastTimer.current = setTimeout(() => setToast(null), kind === "error" ? 5500 : 3200);
  }, []);

  useEffect(() => {
    // Clear any legacy PM → Team Progress project handoff. Modules stay isolated.
    try {
      sessionStorage.removeItem(WORKFLOW_PROJECT_STORAGE_KEY);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    if (viewOnly) {
      setRoleViewOnly(true);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/admin/auth", { cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled && data?.user?.role === "virtual_assistant") {
          setRoleViewOnly(true);
        }
      } catch {
        /* ignore */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [viewOnly]);

  useEffect(
    () => () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    },
    []
  );

  const loadStaff = useCallback(async () => {
    const res = await fetch("/api/admin/staff", { cache: "no-store" });
    if (!res.ok) return false;
    const data = await res.json();
    setStaffList(data.staff || []);
    return true;
  }, []);

  const loadProjectOptions = useCallback(async () => {
    const res = await fetch("/api/admin/workflow/board-projects", { cache: "no-store" });
    if (!res.ok) return false;
    const data = await res.json();
    const options = (data.options || []) as ProjectOption[];
    const running = (data.running || []) as ProjectOption[];
    const boards = (data.teamBoards || []) as ProjectOption[];
    setProjectOptions(options);
    setRunningProjects(running);
    setTeamBoards(boards);
    return true;
  }, []);

  const createBoardProject = useCallback(async () => {
    if (isViewOnly) return;
    const name = newBoardName.trim();
    if (!name) {
      showToast("Project name likho", "error");
      return;
    }
    setCreatingBoard(true);
    try {
      const res = await fetch("/api/admin/workflow/board-projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectName: name }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || "Project create nahi hua", "error");
        return;
      }
      setNewBoardName("");
      setTaskForm((prev) => ({ ...prev, projectId: data.project?.id || prev.projectId }));
      await loadProjectOptions();
      showToast(`“${name}” Team Progress pe add ho gaya`, "success");
    } finally {
      setCreatingBoard(false);
    }
  }, [isViewOnly, newBoardName, loadProjectOptions, showToast]);

  const setBoardActive = useCallback(
    async (id: string, isActive: boolean) => {
      if (isViewOnly) return;
      const res = await fetch("/api/admin/workflow/board-projects", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, isActive }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || "Update failed", "error");
        return;
      }
      if (!isActive && taskForm.projectId === id) {
        setTaskForm((prev) => ({ ...prev, projectId: "" }));
      }
      await loadProjectOptions();
      showToast(isActive ? "Project activated" : "Project paused", "success");
    },
    [isViewOnly, loadProjectOptions, showToast, taskForm.projectId]
  );

  const deleteBoardProject = useCallback(
    async (id: string, name: string) => {
      if (isViewOnly) return;
      const ok = window.confirm(
        `Delete “${name}”?\n\nTasks linked to this board will stay, but the project link will be removed.`
      );
      if (!ok) return;
      const res = await fetch(`/api/admin/workflow/board-projects?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || "Delete failed", "error");
        return;
      }
      if (taskForm.projectId === id) {
        setTaskForm((prev) => ({ ...prev, projectId: "" }));
      }
      if (focusProjectId === id) {
        setFocusProjectId(null);
        setExpandedTodayProject(null);
      }
      await loadProjectOptions();
      showToast(`“${name}” deleted`, "success");
    },
    [isViewOnly, loadProjectOptions, showToast, taskForm.projectId, focusProjectId]
  );

  const loadOverview = useCallback(async (y = yearRef.current, m = monthRef.current) => {
    const seq = ++overviewSeq.current;
    const res = await fetch(`/api/admin/workflow/overview?year=${y}&month=${m}`, { cache: "no-store" });
    if (!res.ok) return false;
    const data = await res.json();
    if (seq !== overviewSeq.current || y !== yearRef.current || m !== monthRef.current) return true;
    setOverview(data);
    return true;
  }, []);

  const loadDayTasks = useCallback(async (staffId: string, date: string) => {
    const res = await fetch(`/api/admin/workflow/tasks?staffId=${staffId}&date=${date}`, { cache: "no-store" });
    if (!res.ok) return false;
    const data = await res.json();
    const sel = selectedRef.current;
    if (sel && (sel.staffId !== staffId || sel.date !== date)) return true;
    setDayTasks(data.tasks || []);
    return true;
  }, []);

  const refreshLive = useCallback(async () => {
    const results = await Promise.all([loadStaff(), loadOverview(), loadProjectOptions()]);
    const sel = selectedRef.current;
    if (sel) results.push(await loadDayTasks(sel.staffId, sel.date));
    return results.every(Boolean);
  }, [loadStaff, loadOverview, loadProjectOptions, loadDayTasks]);

  const checkSync = useCallback(async () => {
    const res = await fetch("/api/admin/workflow/sync", { cache: "no-store" });
    if (!res.ok) return;
    const data = await res.json();
    const next = String(data.stamp || "");
    if (!next || next === stampRef.current) return;
    const ok = await refreshLive();
    if (ok) stampRef.current = next;
  }, [refreshLive]);

  useLivePoll(checkSync, { intervalMs: 3000, enabled: true });

  useEffect(() => {
    void loadStaff();
  }, [loadStaff]);

  useEffect(() => {
    void loadOverview(year, month);
  }, [year, month, loadOverview]);

  const activeStaff = useMemo(() => staffList.filter((s) => s.isActive), [staffList]);

  useEffect(() => {
    if (!taskForm.assignedToId && activeStaff.length === 1) {
      setTaskForm((prev) => ({ ...prev, assignedToId: activeStaff[0].id }));
    }
    if (!reportStaffId && activeStaff.length === 1) {
      setReportStaffId(activeStaff[0].id);
    }
  }, [activeStaff, taskForm.assignedToId, reportStaffId]);

  const buildPeriodPayload = (
    source: "report" | "purge",
    override?: {
      mode?: "day" | "range" | "month";
      staffId?: string;
      date?: string;
      from?: string;
      to?: string;
      year?: number;
      month?: number;
    }
  ) => {
    const mode = override?.mode || (source === "purge" ? purgeMode : reportMode);
    const staffId = override?.staffId || (source === "purge" ? purgeStaffId : reportStaffId);
    const payload: Record<string, unknown> = { staffId, mode };
    if (mode === "day") {
      payload.date = override?.date || (source === "purge" ? purgeDate : reportDate);
    } else if (mode === "range") {
      payload.from = override?.from || (source === "purge" ? purgeFrom : reportFrom);
      payload.to = override?.to || (source === "purge" ? purgeTo : reportTo);
    } else {
      payload.year = override?.year ?? year;
      payload.month = override?.month ?? month;
    }
    return { staffId, payload };
  };

  const exportProgressPdf = async (override?: {
    mode?: "day" | "range" | "month";
    staffId?: string;
    date?: string;
    from?: string;
    to?: string;
    year?: number;
    month?: number;
  }) => {
    const { staffId, payload } = buildPeriodPayload("report", override);
    if (!staffId) {
      showToast("Select an employee for the report", "error");
      return;
    }

    setExporting(true);
    try {
      const res = await fetch("/api/admin/workflow/report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Export failed");
      }
      const blob = await res.blob();
      const cd = res.headers.get("Content-Disposition") || "";
      const match = cd.match(/filename="([^"]+)"/);
      const filename = match?.[1] || "VynTech-Progress-Report.pdf";
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
      showToast("Progress report PDF downloaded", "success");
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Export failed", "error");
    } finally {
      setExporting(false);
    }
  };

  const purgeProgress = async () => {
    if (isViewOnly) return;
    if (!purgeUnlocked) {
      showToast("Unlock the danger zone first", "error");
      return;
    }
    const { staffId, payload } = buildPeriodPayload("purge");
    if (!staffId) {
      showToast("Select an employee to delete tasks", "error");
      return;
    }
    if (purgeConfirmText.trim().toUpperCase() !== "DELETE") {
      showToast('Type DELETE in the confirmation box to proceed', "error");
      return;
    }

    setPurging(true);
    try {
      const previewRes = await fetch("/api/admin/workflow/purge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, dryRun: true }),
      });
      const preview = await previewRes.json().catch(() => ({}));
      if (!previewRes.ok) throw new Error(preview.error || "Could not preview delete");

      const count = Number(preview.count || 0);
      const who = preview.employee?.name || "employee";
      const period = preview.periodLabel || "selected period";

      if (count === 0) {
        showToast(`No tasks to delete for ${who} (${period})`, "info");
        return;
      }

      const ok = window.confirm(
        `Final confirmation\n\nDelete ${count} task${count === 1 ? "" : "s"} for ${who}?\n${period}\n\nThis permanently removes records from the database and cannot be undone.`
      );
      if (!ok) return;

      const res = await fetch("/api/admin/workflow/purge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, confirm: true }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Delete failed");

      const deleted = Number(data.deleted || 0);
      showToast(`Deleted ${deleted} task${deleted === 1 ? "" : "s"} from database`, "success");
      setPurgeConfirmText("");
      setPurgeUnlocked(false);

      const liveOk = await refreshLive();
      if (liveOk) stampRef.current = "";

      const sel = selectedRef.current;
      if (sel && sel.staffId === staffId) {
        await loadDayTasks(sel.staffId, sel.date);
      }
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Delete failed", "error");
    } finally {
      setPurging(false);
    }
  };

  const openDay = async (staffId: string, date: string, name: string) => {
    setSelected({ staffId, date, name });
    setTaskForm((prev) => ({ ...prev, assignedToId: staffId, workDate: date }));
    setReportStaffId(staffId);
    setReportDate(date);
    setReportMode("day");
    await loadDayTasks(staffId, date);
    requestAnimationFrame(() => {
      employeePanelRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    });
  };

  const assignTask = async () => {
    if (isViewOnly) return;
    if (!taskForm.title.trim()) {
      showToast("Task title required", "error");
      return;
    }
    if (!taskForm.assignedToId) {
      showToast("Select an employee", "error");
      return;
    }
    for (const item of assignFiles) {
      if (item.file.size > MAX_ATTACHMENT_BYTES) {
        showToast(`“${item.file.name}” is larger than 25 MB`, "error");
        return;
      }
    }
    if (assignFiles.length > MAX_ATTACHMENTS_PER_TASK) {
      showToast(`Maximum ${MAX_ATTACHMENTS_PER_TASK} attachments per task`, "error");
      return;
    }
    setAssigning(true);
    try {
      const fd = new FormData();
      fd.append("title", taskForm.title.trim());
      fd.append("description", taskForm.description || "");
      fd.append("workLink", taskForm.workLink.trim());
      fd.append("assignedToId", taskForm.assignedToId);
      fd.append("workDate", taskForm.workDate);
      fd.append("priority", taskForm.priority);
      if (taskForm.projectId) fd.append("projectId", taskForm.projectId);
      fd.append("boardScope", "team_progress");
      for (const item of assignFiles) fd.append("files", item.file);

      const res = await fetch("/api/admin/workflow/tasks", {
        method: "POST",
        body: fd,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to assign");

      const attached = data.task?.attachments?.length || 0;
      const who = activeStaff.find((s) => s.id === taskForm.assignedToId)?.name || "employee";
      showToast(
        attached > 0
          ? `Assigned “${taskForm.title.trim()}” to ${who} with ${attached} file${attached === 1 ? "" : "s"}`
          : `Assigned “${taskForm.title.trim()}” to ${who}`,
        "success"
      );
      setTaskForm((prev) => ({
        ...prev,
        title: "",
        description: "",
        workLink: "",
        projectId: prev.projectId,
      }));
      clearAssignFiles();
      const ok = await refreshLive();
      if (ok) stampRef.current = "";
      const sel = selectedRef.current;
      if (sel && sel.staffId === taskForm.assignedToId && sel.date === taskForm.workDate) {
        await loadDayTasks(sel.staffId, sel.date);
      }
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Failed to assign", "error");
    } finally {
      setAssigning(false);
    }
  };

  const createStaff = async () => {
    if (isViewOnly) return;
    setSaving(true);
    try {
      const res = await fetch("/api/admin/staff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, role: form.role === "team_lead" ? "team_lead" : "employee" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed");
      setForm({ name: "", email: "", password: "", role: "employee" });
      setShowCreatePassword(false);
      showToast(form.role === "team_lead" ? "Team Lead created, they can sign in at /workflow" : "Employee created, they can sign in at /workflow", "success");
      const ok = await refreshLive();
      if (ok) stampRef.current = "";
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Failed", "error");
    } finally {
      setSaving(false);
    }
  };

  const resetStaffPassword = async () => {
    if (isViewOnly) return;
    if (!resetId || resetPassword.length < 6) {
      showToast("New password must be 6+ characters", "error");
      return;
    }
    const res = await fetch("/api/admin/staff", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: resetId, password: resetPassword }),
    });
    if (res.ok) {
      showToast("Password updated", "success");
      setResetId(null);
      setResetPassword("");
    } else {
      showToast("Password update failed", "error");
    }
  };

  const toggleActive = async (id: string, isActive: boolean) => {
    if (isViewOnly) return;
    const res = await fetch("/api/admin/staff", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, isActive }),
    });
    if (!res.ok) {
      showToast("Could not update employee status", "error");
      return;
    }
    const ok = await refreshLive();
    if (ok) stampRef.current = "";
  };

  const setStaffRole = async (id: string, role: "employee" | "team_lead") => {
    if (isViewOnly) return;
    const res = await fetch("/api/admin/staff", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, role }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showToast(data.error || "Could not update staff role", "error");
      return;
    }
    showToast(role === "team_lead" ? "Staff is now a Team Lead" : "Staff is now an employee", "success");
    const ok = await refreshLive();
    if (ok) stampRef.current = "";
  };

  const days = overview?.daysInMonth || new Date(year, month, 0).getDate();
  const dayKeys = useMemo(
    () => Array.from({ length: days }, (_, i) => `${year}-${String(month).padStart(2, "0")}-${String(i + 1).padStart(2, "0")}`),
    [year, month, days]
  );

  const todayByProject = (overview?.todayByProject || []).filter((proj) =>
    focusProjectId ? proj.projectId === focusProjectId : true
  );
  const teamToday = overview?.teamToday;
  const overviewTodayKey = overview?.todayKey || todayKey();

  const dayTasksByProject = useMemo(() => {
    const map = new Map<string, { key: string; name: string; tasks: Task[] }>();
    for (const t of dayTasks) {
      const isTp = t.project?.source === "team_progress";
      const key = isTp && t.projectId ? t.projectId : "__none__";
      const name = isTp && t.project?.name ? t.project.name : "No project";
      let bucket = map.get(key);
      if (!bucket) {
        bucket = { key, name, tasks: [] };
        map.set(key, bucket);
      }
      bucket.tasks.push(t);
    }
    return Array.from(map.values()).sort((a, b) => {
      if (a.key === "__none__") return 1;
      if (b.key === "__none__") return -1;
      return a.name.localeCompare(b.name);
    });
  }, [dayTasks]);

  const openEmployee = (staffId: string, name: string) => {
    const fromOverview = overview?.staff.find((s) => s.id === staffId);
    const fromList = staffList.find((s) => s.id === staffId);
    const row = fromOverview || (fromList
      ? {
          id: fromList.id,
          name: fromList.name,
          email: fromList.email,
          color: fromList.color,
          role: fromList.role,
        }
      : null);
    if (!row) {
      showToast("Employee not found", "error");
      return;
    }
    setReportStaffId(staffId);
    setPreviewStaff(row);
  };

  useEffect(() => {
    if (!previewStaff) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPreviewStaff(null);
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [previewStaff]);

  const input =
    "pm-field";

  /** Team Progress actions — black bg / white text (light admin). */
  const tpBtn =
    "tp-btn inline-flex items-center justify-center rounded-lg bg-slate-900 text-white border border-slate-900 font-medium hover:bg-black disabled:opacity-50 transition-colors";
  const tpBtnSm = `${tpBtn} text-xs px-3 py-1.5`;
  const tpBtnMd = `${tpBtn} text-sm px-4 py-2`;
  const tpBtnXs = `${tpBtn} text-[11px] px-2.5 py-1.5`;
  const tpBtnToggle = (active: boolean) =>
    `${tpBtnSm} ${active ? "ring-2 ring-offset-1 ring-slate-400" : "opacity-70 hover:opacity-100"}`;

  const shiftMonth = (delta: number) => {
    const d = new Date(year, month - 1 + delta, 1);
    setYear(d.getFullYear());
    setMonth(d.getMonth() + 1);
    setSelected(null);
  };

  return (
    <div className="admin-team-progress space-y-6 relative">
      {isViewOnly ? (
        <div className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-sm text-white/70">
          View only — calendar, day boards, and PDF export. Assign, employees, boards, and Danger zone are Owner-only.
        </div>
      ) : null}
      {toast ? (
        <div
          role="status"
          className={`admin-toast fixed top-20 right-4 z-[80] w-[min(100%-2rem,22rem)] rounded-xl border overflow-hidden ${
            toast.kind === "success"
              ? "admin-toast--success"
              : toast.kind === "error"
                ? "admin-toast--error"
                : "admin-toast--info"
          }`}
        >
          <div className="flex items-start gap-3 px-4 py-3.5">
            <span className="admin-toast__icon mt-0.5 shrink-0" aria-hidden>
              {toast.kind === "success" ? (
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              ) : toast.kind === "error" ? (
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
                </svg>
              ) : (
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M11.25 11.25l.041-.02a.75.75 0 011.063.852l-.708 2.836a.75.75 0 001.063.853l.041-.021M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-9-3.75h.008v.008H12V8.25z" />
                </svg>
              )}
            </span>
            <div className="flex-1 min-w-0 pt-0.5">
              <p className="admin-toast__label text-[10px] font-semibold uppercase tracking-wider mb-0.5">
                {toast.kind === "success" ? "Success" : toast.kind === "error" ? "Error" : "Notice"}
              </p>
              <p className="admin-toast__text text-sm leading-snug break-words">{toast.text}</p>
            </div>
            <button
              type="button"
              aria-label="Dismiss"
              onClick={() => {
                if (toastTimer.current) clearTimeout(toastTimer.current);
                setToast(null);
              }}
              className="admin-toast__close shrink-0 rounded-md p-1 -mr-1 -mt-0.5"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
          <div className="admin-toast__progress" />
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="inline-flex items-center gap-1.5 text-[11px] px-2.5 py-1 rounded-full border border-emerald-500/40 text-emerald-700 bg-emerald-50 admin-live-pill">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
          Live updates
        </span>
      </div>

      <div className="bg-white/[0.03] border border-white/10 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-white/10 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-white font-semibold text-sm">Today by project</h3>
            <p className="text-white/35 text-xs mt-0.5">
              {overviewTodayKey} · Team Progress boards at a glance
              {focusProjectId ? " · filtered" : ""}
            </p>
            {focusProjectId ? (
              <button
                type="button"
                onClick={() => setFocusProjectId(null)}
                className={`${tpBtnXs} mt-1`}
              >
                Clear project filter
              </button>
            ) : null}
          </div>
          {teamToday ? (
            <div className="flex flex-wrap gap-2 text-[11px]">
              <span className="px-2 py-1 rounded-md border border-white/15 text-white/70 bg-white/[0.04]">
                {teamToday.total} tasks
              </span>
              <span className="px-2 py-1 rounded-md border border-emerald-500/30 text-emerald-300/90 bg-emerald-500/10">
                {teamToday.done} done
              </span>
              {teamToday.percent != null ? (
                <span className="px-2 py-1 rounded-md border border-[#00B4FF]/30 text-[#7dd3fc] bg-[#00B4FF]/10">
                  {teamToday.percent}%
                </span>
              ) : null}
            </div>
          ) : null}
        </div>
        {todayByProject.length === 0 ? (
          <p className="px-4 py-8 text-center text-white/40 text-sm">
            No workflow tasks today yet.
          </p>
        ) : (
          <ul className="divide-y divide-white/5">
            {todayByProject.map((proj) => {
              const key = proj.projectId || "__none__";
              const open = expandedTodayProject === key;
              return (
                <li key={key}>
                  <button
                    type="button"
                    onClick={() => setExpandedTodayProject(open ? null : key)}
                    className="w-full text-left px-4 py-3 hover:bg-white/[0.03] transition-colors"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-white text-sm font-medium truncate">{proj.projectName}</p>
                        <p className="text-white/40 text-[11px] mt-0.5 truncate">
                          {proj.people.map((p) => p.name).join(", ") || "—"}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {proj.inProgress > 0 ? (
                          <span className="text-[10px] px-1.5 py-0.5 rounded border border-sky-400 bg-sky-50 text-sky-900 font-semibold">
                            {proj.inProgress} in progress
                          </span>
                        ) : null}
                        {proj.todo > 0 ? (
                          <span className="text-[10px] px-1.5 py-0.5 rounded border border-slate-400/40 bg-slate-500/15 text-slate-200">
                            {proj.todo} to do
                          </span>
                        ) : null}
                        {proj.blocked > 0 ? (
                          <span className="text-[10px] px-1.5 py-0.5 rounded border border-amber-400 bg-amber-50 text-amber-900 font-semibold">
                            {proj.blocked} on hold
                          </span>
                        ) : null}
                        <span className="text-[10px] px-1.5 py-0.5 rounded border border-emerald-400/40 bg-emerald-500/15 text-emerald-200">
                          {proj.done}/{proj.total} done
                          {proj.percent != null ? ` · ${proj.percent}%` : ""}
                        </span>
                        <span className="text-white/30 text-xs ml-1">{open ? "▾" : "▸"}</span>
                      </div>
                    </div>
                  </button>
                  {open ? (
                    <ul className="px-4 pb-3 space-y-1.5">
                      {proj.tasks.map((t) => (
                        <li
                          key={t.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/[0.02] px-3 py-2"
                        >
                          <div className="min-w-0">
                            <p className="text-white/85 text-xs font-medium truncate">{t.title}</p>
                            <p className="text-white/35 text-[10px] mt-0.5">{t.assigneeName}</p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span
                              className={`admin-status-chip inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-md border ${statusBadge(t.status)}`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusDot(t.status)}`} />
                              {STATUS_LABEL[t.status] || t.status}
                            </span>
                            <button
                              type="button"
                              className={tpBtnXs}
                              onClick={() => {
                                const s = overview?.staff.find((x) => x.id === t.assigneeId);
                                if (s) void openDay(s.id, overviewTodayKey, s.name);
                              }}
                            >
                              Open day
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className={`grid grid-cols-1 gap-4 items-start ${isViewOnly ? "" : "xl:grid-cols-[minmax(0,1fr)_300px]"}`}>
      {!isViewOnly ? (
      <div className="bg-white/[0.03] border border-white/10 rounded-xl p-4 space-y-3">
        <div>
          <h3 className="text-white font-semibold text-sm">Assign task</h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
          <div className="md:col-span-2 xl:col-span-2">
            <label className="block text-white/40 text-[11px] mb-1">Task</label>
            <input
              className={input}
              placeholder="What needs to be done?"
              value={taskForm.title}
              onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  assignTask();
                }
              }}
            />
          </div>
          <div>
            <label className="block text-white/40 text-[11px] mb-1">Assign to</label>
            <select
              className={input}
              value={taskForm.assignedToId}
              onChange={(e) => setTaskForm({ ...taskForm, assignedToId: e.target.value })}
            >
              <option value="" className="bg-[#0a0a1a]">
                Select employee…
              </option>
              {activeStaff.map((s) => (
                <option key={s.id} value={s.id} className="bg-[#0a0a1a]">
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-white/40 text-[11px] mb-1">Work date</label>
            <input
              className={input}
              type="date"
              value={taskForm.workDate}
              onChange={(e) => setTaskForm({ ...taskForm, workDate: e.target.value })}
            />
          </div>
          <div className="md:col-span-2 xl:col-span-2">
            <label className="block text-white/40 text-[11px] mb-1">
              Project <span className="text-white/25 font-normal">(optional)</span>
            </label>
            <select
              className={input}
              value={taskForm.projectId}
              onChange={(e) => setTaskForm({ ...taskForm, projectId: e.target.value })}
            >
              <option value="" className="bg-[#0a0a1a]">
                No project link
              </option>
              {projectOptions.map((p) => (
                <option key={p.id} value={p.id} className="bg-[#0a0a1a]">
                  {p.projectName}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="md:col-span-2">
            <label className="block text-white/40 text-[11px] mb-1">Notes (optional)</label>
            <input
              className={input}
              placeholder="Context for the employee"
              value={taskForm.description}
              onChange={(e) => setTaskForm({ ...taskForm, description: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-white/40 text-[11px] mb-1">Priority</label>
            <select
              className={input}
              value={taskForm.priority}
              onChange={(e) => setTaskForm({ ...taskForm, priority: e.target.value })}
            >
              <option value="low" className="bg-[#0a0a1a]">
                Low
              </option>
              <option value="medium" className="bg-[#0a0a1a]">
                Medium
              </option>
              <option value="high" className="bg-[#0a0a1a]">
                High
              </option>
            </select>
          </div>
        </div>
        <div>
          <label className="block text-white/40 text-[11px] mb-1">
            Work link <span className="text-white/25 font-normal">(optional)</span>
          </label>
          <input
            className={input}
            type="url"
            inputMode="url"
            placeholder="https://vyntechsolutions.ca/about"
            value={taskForm.workLink}
            onChange={(e) => setTaskForm({ ...taskForm, workLink: e.target.value })}
          />
          <p className="text-white/30 text-[11px] mt-1">
            Link to the page or deliverable so progress is easy to verify.
          </p>
        </div>
        <div>
          <div className="flex items-end justify-between gap-3 mb-1.5">
            <label className="block text-white/40 text-[11px]">
              Attachments
              <span className="text-white/25 font-normal"> (optional)</span>
            </label>
            {assignFiles.length > 0 ? (
              <button
                type="button"
                onClick={clearAssignFiles}
                className={tpBtnXs}
              >
                Clear all
              </button>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 mb-2">
            <button
              type="button"
              onClick={() => assignFileRef.current?.click()}
              className={`${tpBtnSm} gap-2`}
            >
              <svg className="w-3.5 h-3.5 opacity-80" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
              </svg>
              Choose files
            </button>
            <input
              ref={assignFileRef}
              type="file"
              multiple
              className="sr-only"
              onChange={(e) => {
                const list = e.target.files;
                if (list?.length) addAssignFiles(list);
                e.target.value = "";
              }}
            />
            <span className="text-white/30 text-[11px]">Max 25 MB each · any file type</span>
          </div>
          {assignFiles.length > 0 ? (
            <ul className="space-y-1.5">
              {assignFiles.map((item) => {
                const isImage = Boolean(item.previewUrl);
                return (
                  <li
                    key={item.id}
                    className="group flex items-center gap-3 rounded-lg border border-white/10 bg-white/[0.03] pl-1.5 pr-2 py-1.5"
                  >
                    <div className="w-11 h-11 shrink-0 rounded-md overflow-hidden bg-white/[0.06] border border-white/10 flex items-center justify-center">
                      {isImage && item.previewUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={item.previewUrl}
                          alt=""
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-[9px] font-semibold tracking-wide text-[#0055FF]">
                          {fileExtLabel(item.file.name)}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[12px] text-white/85 truncate leading-snug" title={item.file.name}>
                        {item.file.name}
                      </p>
                      <p className="text-[10px] text-white/35 tabular-nums mt-0.5">
                        {formatFileSize(item.file.size)}
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label={`Remove ${item.file.name}`}
                      title="Remove"
                      onClick={() => removeAssignFile(item.id)}
                      className="shrink-0 w-7 h-7 rounded-md flex items-center justify-center text-white/35 hover:text-red-500 hover:bg-red-500/10 transition-colors"
                    >
                      <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </div>
        <button
          type="button"
          disabled={assigning || activeStaff.length === 0}
          onClick={assignTask}
          className={tpBtnMd}
        >
          {assigning ? "Assigning…" : "Assign task"}
        </button>
        {activeStaff.length === 0 ? (
          <p className="text-amber-900 text-xs font-medium">Pehle niche se employee account banao.</p>
        ) : null}
      </div>
      ) : null}

      <aside className="bg-white/[0.03] border border-white/10 rounded-xl overflow-hidden xl:sticky xl:top-4">
        <div className="p-4 border-b border-white/10 space-y-3">
          <div>
            <h3 className="text-white font-semibold text-sm">Active projects</h3>
            <p className="text-white/35 text-xs mt-0.5">
              {isViewOnly
                ? "Team Progress boards (view only)"
                : "Only Team Progress boards (separate from Project Manager)"}
            </p>
          </div>
          {!isViewOnly ? (
          <div className="flex gap-2">
            <input
              className={`${input} flex-1 min-w-0`}
              placeholder="New Team Progress project"
              value={newBoardName}
              onChange={(e) => setNewBoardName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void createBoardProject();
                }
              }}
            />
            <button
              type="button"
              disabled={creatingBoard || !newBoardName.trim()}
              onClick={() => void createBoardProject()}
              className={`${tpBtnXs} shrink-0`}
            >
              {creatingBoard ? "…" : "Add"}
            </button>
          </div>
          ) : null}
        </div>
        <div className="max-h-[min(420px,55vh)] overflow-y-auto">
          {runningProjects.length === 0 ? (
            <p className="p-4 text-white/40 text-xs leading-relaxed">
              Abhi koi Team Progress project nahi. Upar se naya board add karo.
            </p>
          ) : (
            <ul className="divide-y divide-white/5">
              {runningProjects.map((p) => {
                const selected = taskForm.projectId === p.id || focusProjectId === p.id;
                return (
                  <li key={p.id} className={`px-3 py-2.5 ${selected ? "bg-white/[0.06]" : ""}`}>
                    <button
                      type="button"
                      className="w-full text-left"
                      onClick={() => {
                        setTaskForm((prev) => ({ ...prev, projectId: p.id }));
                        setFocusProjectId(p.id);
                        setExpandedTodayProject(p.id);
                      }}
                      title={isViewOnly ? "Filter Today by project" : "Select for assign + filter Today by project"}
                    >
                      <p className="text-white text-sm font-medium leading-snug truncate">{p.projectName}</p>
                      <p className="text-white/40 text-[11px] mt-1 tabular-nums">
                        {(p.openToday || 0) > 0
                          ? `${p.openToday} open today`
                          : `${p.taskCount || 0} task${(p.taskCount || 0) === 1 ? "" : "s"} total`}
                      </p>
                    </button>
                    {!isViewOnly ? (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        className={tpBtnXs}
                        onClick={() => {
                          setTaskForm((prev) => ({ ...prev, projectId: p.id }));
                        }}
                      >
                        Use in assign
                      </button>
                      <button
                        type="button"
                        className={tpBtnXs}
                        onClick={() => void setBoardActive(p.id, false)}
                      >
                        Pause
                      </button>
                      <button
                        type="button"
                        className={tpBtnXs}
                        onClick={() => void deleteBoardProject(p.id, p.projectName)}
                      >
                        Delete
                      </button>
                    </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
          {!isViewOnly && teamBoards.some((b) => b.isActive === false) ? (
            <div className="border-t border-white/10 p-3 space-y-2">
              <p className="text-[10px] uppercase tracking-wide text-white/35 font-semibold">Paused boards</p>
              {teamBoards
                .filter((b) => b.isActive === false)
                .map((p) => (
                  <div key={p.id} className="flex items-center justify-between gap-2">
                    <span className="text-white/55 text-xs truncate">{p.projectName}</span>
                    <div className="flex gap-1.5 shrink-0">
                      <button
                        type="button"
                        className={tpBtnXs}
                        onClick={() => void setBoardActive(p.id, true)}
                      >
                        Resume
                      </button>
                      <button
                        type="button"
                        className={tpBtnXs}
                        onClick={() => void deleteBoardProject(p.id, p.projectName)}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
            </div>
          ) : null}
        </div>
      </aside>
      </div>

      <div className="bg-white/[0.03] border border-white/10 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-white/10 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-white font-semibold text-sm">Team calendar</h3>
            <p className="text-white/35 text-xs">
              Click an employee name for their full Daily Progress panel, or a day cell for that date
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap justify-end">
            <button
              type="button"
              disabled={exporting || !reportStaffId}
              title={!reportStaffId ? "Select an employee in Export progress report" : "Export full month PDF"}
              onClick={() => void exportProgressPdf({ mode: "month", staffId: reportStaffId, year, month })}
              className={`${tpBtnXs} disabled:opacity-40`}
            >
              {exporting ? "PDF…" : "Month PDF"}
            </button>
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              className={`${tpBtnXs} min-w-[2rem] px-2`}
              aria-label="Previous month"
            >
              ‹
            </button>
            <span className="text-sm text-white font-medium min-w-[140px] text-center">
              {new Date(year, month - 1, 1).toLocaleString("en-CA", { month: "long", year: "numeric" })}
            </span>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              className={`${tpBtnXs} min-w-[2rem] px-2`}
              aria-label="Next month"
            >
              ›
            </button>
          </div>
        </div>
        <div className="overflow-auto max-h-[min(420px,55vh)]">
          <table className="min-w-full text-xs">
            <thead className="sticky top-0 z-10">
              <tr>
                <th className="sticky left-0 z-20 bg-[#0a0a1a] text-left text-white font-semibold px-3 py-2 min-w-[140px]">
                  Employee
                </th>
                {dayKeys.map((k) => (
                  <th key={k} className="bg-[#0a0a1a] text-white font-semibold px-0.5 py-2 w-7">
                    {Number(k.slice(8))}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(overview?.staff || []).map((s) => (
                <tr key={s.id} className="border-t border-white/5">
                  <td className="sticky left-0 bg-[#0a0a1a] px-3 py-1.5">
                    <button
                      type="button"
                      title={`Open ${s.name}'s Daily Progress panel`}
                      onClick={() => openEmployee(s.id, s.name)}
                      className={`flex items-center gap-2 max-w-[150px] text-left rounded-md px-1.5 py-1 -mx-1.5 transition-colors hover:bg-white/10 ${
                        previewStaff?.id === s.id || selected?.staffId === s.id
                          ? "bg-white/10 ring-1 ring-[#0055FF]/50"
                          : ""
                      }`}
                    >
                      <span className="w-2 h-2 rounded-full shrink-0" style={{ background: s.color }} />
                      <span
                        className={`truncate text-sm font-medium ${
                          previewStaff?.id === s.id || selected?.staffId === s.id ? "text-[#00B4FF]" : "text-white"
                        }`}
                      >
                        {s.name}
                      </span>
                    </button>
                  </td>
                  {dayKeys.map((k) => {
                    const cell = overview?.grid[s.id]?.[k];
                    return (
                      <td key={k} className="p-0.5">
                        <button
                          type="button"
                          title={`${s.name} ${k}${cell?.percent != null ? `, ${cell.percent}%` : ""}`}
                          onClick={() => openDay(s.id, k, s.name)}
                          className={`block w-6 h-6 mx-auto rounded-sm ${cellClass(cell?.percent ?? null)} ${
                            selected?.staffId === s.id && selected.date === k ? "ring-1 ring-white" : ""
                          } ${isWeekendKey(k) ? "opacity-60" : ""}`}
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
              {!overview?.staff.length ? (
                <tr>
                  <td colSpan={days + 1} className="px-3 py-8 text-center text-white/40">
                    {isViewOnly
                      ? "No employees in Team Progress yet."
                      : "Add employees below. They sign in at /workflow."}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
        <div className="px-4 py-3 border-t border-white/10 flex flex-wrap gap-3 text-[11px] text-white/40">
          <span className="flex items-center gap-1.5">
            <i className="w-3 h-3 rounded-sm tp-heat-empty bg-white/[0.04] inline-block" /> Empty
          </span>
          <span className="flex items-center gap-1.5">
            <i className="w-3 h-3 rounded-sm tp-heat-zero bg-white/15 inline-block" /> 0%
          </span>
          <span className="flex items-center gap-1.5">
            <i className="w-3 h-3 rounded-sm tp-heat-low bg-amber-500/45 inline-block" /> 1–49%
          </span>
          <span className="flex items-center gap-1.5">
            <i className="w-3 h-3 rounded-sm tp-heat-mid bg-[#0055FF]/55 inline-block" /> 50–99%
          </span>
          <span className="flex items-center gap-1.5">
            <i className="w-3 h-3 rounded-sm tp-heat-full bg-emerald-500/55 inline-block" /> 100%
          </span>
        </div>
      </div>

      {selected ? (
        <div
          ref={employeePanelRef}
          className="bg-white/[0.03] border border-white/10 rounded-xl p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <p className="text-white/40 text-[11px] uppercase tracking-wide">Day tasks</p>
              <h3 className="text-white font-semibold text-sm mt-0.5">
                {selected.name}
              </h3>
              <p className="text-white/45 text-xs mt-0.5">{selected.date}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="date"
                className="bg-white/5 border border-white/10 rounded-lg px-2.5 py-1.5 text-white text-xs outline-none focus:border-[#00B4FF]/50"
                value={selected.date}
                onChange={(e) => {
                  if (e.target.value) void openDay(selected.staffId, e.target.value, selected.name);
                }}
              />
              <button
                type="button"
                disabled={exporting}
                onClick={() =>
                  void exportProgressPdf({
                    mode: "day",
                    staffId: selected.staffId,
                    date: selected.date,
                  })
                }
                className={tpBtnSm}
              >
                {exporting ? "Generating…" : "Export day PDF"}
              </button>
            </div>
          </div>
          {dayTasks.length === 0 ? (
            <p className="text-white/40 text-sm">No tasks this day.</p>
          ) : (
            <div className="space-y-4 max-h-[min(420px,55vh)] overflow-y-auto overscroll-contain pr-1">
              {dayTasksByProject.map((group) => (
                <div key={group.key} className="space-y-2">
                  <div className="flex items-center justify-between gap-2 px-0.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[#7dd3fc]">
                      {group.name}
                    </p>
                    <span className="text-[10px] text-white/35">
                      {group.tasks.length} task{group.tasks.length === 1 ? "" : "s"}
                    </span>
                  </div>
                  <ul className="space-y-2">
              {group.tasks.map((t) => (
                <li
                  key={t.id}
                  className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 bg-white/[0.03] border border-white/10 rounded-xl px-3.5 py-3"
                >
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-white text-sm font-medium leading-snug break-words">{t.title}</p>
                      {t.project?.source === "team_progress" && t.project.name && dayTasksByProject.length === 1 ? (
                        <span
                          title={t.project.name}
                          className="max-w-[160px] truncate text-[10px] font-medium px-1.5 py-0.5 rounded border border-[#00B4FF]/35 bg-[#00B4FF]/10 text-[#7dd3fc]"
                        >
                          {t.project.name}
                        </span>
                      ) : null}
                    </div>
                    {t.description ? (
                      <p className="text-white/45 text-xs leading-relaxed line-clamp-2 break-words">{t.description}</p>
                    ) : null}
                    {t.workLink ? (
                      <a
                        href={t.workLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-[12px] text-[#7dd3fc] hover:underline break-all"
                        title={t.workLink}
                      >
                        <svg className="w-3.5 h-3.5 shrink-0 opacity-80" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
                        </svg>
                        <span className="truncate max-w-[260px]">{workLinkLabel(t.workLink)}</span>
                      </a>
                    ) : null}
                    {t.createdBy ? <p className="text-white/35 text-[11px]">from {t.createdBy.name}</p> : null}
                    <div className="pt-0.5 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-white/35 text-[10px] font-medium uppercase tracking-wide">
                          Attachments{t.attachments?.length ? ` (${t.attachments.length})` : ""}
                        </p>
                        {!isViewOnly ? (
                        <label className={`${tpBtnXs} cursor-pointer`}>
                          Add files
                          <input
                            type="file"
                            multiple
                            className="hidden"
                            onChange={async (e) => {
                              const list = e.target.files;
                              if (!list?.length) return;
                              const current = t.attachments?.length || 0;
                              if (current + list.length > MAX_ATTACHMENTS_PER_TASK) {
                                showToast(`Maximum ${MAX_ATTACHMENTS_PER_TASK} files per task`, "error");
                                e.target.value = "";
                                return;
                              }
                              for (const file of Array.from(list)) {
                                if (file.size > MAX_ATTACHMENT_BYTES) {
                                  showToast(`“${file.name}” is larger than 25 MB`, "error");
                                  e.target.value = "";
                                  return;
                                }
                              }
                              const fd = new FormData();
                              fd.append("taskId", t.id);
                              for (const file of Array.from(list)) fd.append("files", file);
                              const up = await fetch("/api/admin/workflow/attachments", { method: "POST", body: fd });
                              const upData = await up.json().catch(() => ({}));
                              e.target.value = "";
                              if (!up.ok) {
                                showToast(upData.error || "Upload failed", "error");
                                return;
                              }
                              showToast("Attachment uploaded", "success");
                              const sel = selectedRef.current;
                              if (sel) await loadDayTasks(sel.staffId, sel.date);
                            }}
                          />
                        </label>
                        ) : null}
                      </div>
                      {t.attachments && t.attachments.length > 0 ? (
                        <ul className="space-y-1">
                          {t.attachments.map((a) => (
                            <li key={a.id} className="flex items-center gap-2 flex-wrap">
                              <span className="truncate max-w-[180px] text-[11px] text-white/80" title={a.fileName}>
                                {a.fileName}
                              </span>
                              <span className="text-white/40 tabular-nums text-[10px] shrink-0">
                                {formatFileSize(a.sizeBytes)}
                              </span>
                              <a
                                href={`/api/admin/workflow/attachments?id=${encodeURIComponent(a.id)}&open=1`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className={`${tpBtnXs} shrink-0 no-underline`}
                              >
                                Open
                              </a>
                              <a
                                href={`/api/admin/workflow/attachments?id=${encodeURIComponent(a.id)}`}
                                download={a.fileName}
                                className={`${tpBtnXs} shrink-0 no-underline`}
                              >
                                Download
                              </a>
                              {!isViewOnly ? (
                              <button
                                type="button"
                                className={`${tpBtnXs} shrink-0`}
                                onClick={async () => {
                                  if (!window.confirm("Remove this attachment?")) return;
                                  const res = await fetch(
                                    `/api/admin/workflow/attachments?id=${encodeURIComponent(a.id)}`,
                                    { method: "DELETE" }
                                  );
                                  if (!res.ok) {
                                    showToast("Could not remove attachment", "error");
                                    return;
                                  }
                                  showToast("Attachment removed", "success");
                                  const sel = selectedRef.current;
                                  if (sel) await loadDayTasks(sel.staffId, sel.date);
                                }}
                              >
                                Remove
                              </button>
                              ) : null}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-white/30 text-[11px]">No files yet</p>
                      )}
                    </div>
                    {t.timing ? (
                      <div className="pt-0.5">
                        <p className="text-white/35 text-[10px] font-medium uppercase tracking-wide mb-1.5">
                          Time on this task
                        </p>
                        <div className="grid grid-cols-3 gap-1.5 max-w-md">
                          <div className="admin-timing-meter admin-timing-meter--total px-2.5 py-2">
                            <p className="admin-timing-meter__label">To do → Done</p>
                            <p className="admin-timing-meter__value tabular-nums mt-0.5">
                              {formatDuration(t.timing.elapsedMs)}
                            </p>
                          </div>
                          <div className="admin-timing-meter admin-timing-meter--work px-2.5 py-2">
                            <p className="admin-timing-meter__label">In progress</p>
                            <p className="admin-timing-meter__value tabular-nums mt-0.5">
                              {formatDuration(t.timing.activeMs)}
                            </p>
                          </div>
                          <div className="admin-timing-meter admin-timing-meter--hold px-2.5 py-2">
                            <p className="admin-timing-meter__label">On hold</p>
                            <p className="admin-timing-meter__value tabular-nums mt-0.5">
                              {formatDuration(t.timing.blockedTotalMs)}
                            </p>
                          </div>
                        </div>
                      </div>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap sm:flex-col sm:items-end gap-1.5 shrink-0">
                    <span
                      className={`admin-status-chip inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide px-2.5 py-1 rounded-md border ${statusBadge(t.status)}`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusDot(t.status)}`} />
                      {STATUS_LABEL[t.status] || t.status.replace("_", " ")}
                    </span>
                    <span
                      className={`admin-priority-chip inline-flex text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-md border ${priorityBadge(t.priority)}`}
                    >
                      {t.priority || "medium"}
                    </span>
                  </div>
                </li>
              ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}

      <div className="bg-white/[0.03] border border-white/10 rounded-xl p-4 space-y-3">
        <div>
          <h3 className="text-white font-semibold text-sm">Export progress report</h3>
          <p className="text-white/35 text-xs mt-0.5">
            Download a professional PDF with KPIs, daily completion, and task register
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: "month" as const, label: "Full month" },
              { id: "day" as const, label: "Selected day" },
              { id: "range" as const, label: "Date range" },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setReportMode(opt.id)}
              className={tpBtnToggle(reportMode === opt.id)}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
          <div className="md:col-span-2 xl:col-span-2">
            <label className="block text-white/40 text-[11px] mb-1">Employee</label>
            <select
              className={input}
              value={reportStaffId}
              onChange={(e) => setReportStaffId(e.target.value)}
            >
              <option value="" className="bg-[#0a0a1a]">
                Select employee…
              </option>
              {activeStaff.map((s) => (
                <option key={s.id} value={s.id} className="bg-[#0a0a1a]">
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          {reportMode === "month" ? (
            <div className="md:col-span-2 xl:col-span-2 flex items-end">
              <p className="text-sm text-white/70 pb-2">
                Uses calendar month:{" "}
                <span className="text-white font-medium">
                  {new Date(year, month - 1, 1).toLocaleString("en-CA", { month: "long", year: "numeric" })}
                </span>
              </p>
            </div>
          ) : null}

          {reportMode === "day" ? (
            <div>
              <label className="block text-white/40 text-[11px] mb-1">Date</label>
              <input
                className={input}
                type="date"
                value={reportDate}
                onChange={(e) => setReportDate(e.target.value)}
              />
            </div>
          ) : null}

          {reportMode === "range" ? (
            <>
              <div>
                <label className="block text-white/40 text-[11px] mb-1">From</label>
                <input
                  className={input}
                  type="date"
                  value={reportFrom}
                  onChange={(e) => setReportFrom(e.target.value)}
                />
              </div>
              <div>
                <label className="block text-white/40 text-[11px] mb-1">To</label>
                <input
                  className={input}
                  type="date"
                  value={reportTo}
                  onChange={(e) => setReportTo(e.target.value)}
                />
              </div>
            </>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={exporting || activeStaff.length === 0}
            onClick={() => void exportProgressPdf()}
            className={tpBtnMd}
          >
            {exporting ? "Generating PDF…" : "Download PDF report"}
          </button>
          {selected ? (
            <button
              type="button"
              disabled={exporting}
              onClick={() =>
                void exportProgressPdf({
                  mode: "day",
                  staffId: selected.staffId,
                  date: selected.date,
                })
              }
              className={tpBtnSm}
            >
              Export selected day ({selected.name})
            </button>
          ) : null}
        </div>
      </div>

      <div className={`grid grid-cols-1 gap-6 ${isViewOnly ? "" : "lg:grid-cols-2"}`}>
        {!isViewOnly ? (
        <div className="bg-white/[0.03] border border-white/10 rounded-xl p-4 space-y-3">
          <h3 className="text-white font-semibold text-sm">Add staff</h3>
          <input className={input} placeholder="Full name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <select className={input} value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
            <option value="employee">Employee</option>
            <option value="team_lead">Team Lead</option>
          </select>
          <input className={input} type="email" placeholder="Work email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <div className="relative">
            <input
              className={`${input} pr-12`}
              type={showCreatePassword ? "text" : "password"}
              placeholder="Temporary password (6+)"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              autoComplete="new-password"
            />
            <button
              type="button"
              onClick={() => setShowCreatePassword((v) => !v)}
              className="absolute inset-y-0 right-0 px-3 flex items-center text-white/45 hover:text-white/80"
              title={showCreatePassword ? "Hide password" : "Show password"}
            >
              {showCreatePassword ? (
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
                </svg>
              ) : (
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                </svg>
              )}
            </button>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={createStaff}
            className={tpBtnMd}
          >
            {saving ? "Saving…" : "Create account"}
          </button>
        </div>
        ) : null}

        <div className="tp-staff-dir bg-white/[0.03] border border-white/10 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-white/10">
            <h3 className="text-white font-semibold text-sm">Staff directory</h3>
            {isViewOnly ? (
              <p className="text-white/35 text-xs mt-0.5">View boards only — password and account controls are Owner-only.</p>
            ) : null}
          </div>
          <div className="max-h-72 overflow-y-auto">
            {staffList.map((s) => (
              <div key={s.id} className="px-4 py-3 border-b border-white/5 space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-white text-sm font-medium truncate">{s.name}</p>
                    <p className="text-white/40 text-xs truncate">{s.email} · {s.role === "team_lead" ? "Team Lead" : "Employee"}</p>
                  </div>
                  <div className="flex flex-wrap justify-end gap-1.5 shrink-0">
                    {s.isActive ? (
                      <button
                        type="button"
                        onClick={() => openEmployee(s.id, s.name)}
                        className={tpBtnXs}
                      >
                        View board
                      </button>
                    ) : (
                      <span className="text-white/35 text-[11px] px-1">Inactive</span>
                    )}
                    {!isViewOnly ? (
                    <>
                    <button
                      type="button"
                      onClick={() => {
                        setResetId(s.id);
                        setResetPassword("");
                        setShowResetPassword(false);
                      }}
                      className={tpBtnXs}
                    >
                      Reset password
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleActive(s.id, !s.isActive)}
                      className={tpBtnXs}
                    >
                      {s.isActive ? "Deactivate" : "Activate"}
                    </button>
                    <button
                      type="button"
                      onClick={() => void setStaffRole(s.id, s.role === "team_lead" ? "employee" : "team_lead")}
                      className={tpBtnXs}
                    >
                      {s.role === "team_lead" ? "Make employee" : "Make Team Lead"}
                    </button>
                    </>
                    ) : null}
                  </div>
                </div>
                {!isViewOnly && resetId === s.id ? (
                  <div className="flex gap-2">
                    <div className="relative flex-1 min-w-0">
                      <input
                        className={`${input} pr-12`}
                        type={showResetPassword ? "text" : "password"}
                        placeholder="New password"
                        value={resetPassword}
                        onChange={(e) => setResetPassword(e.target.value)}
                        autoComplete="new-password"
                      />
                      <button
                        type="button"
                        onClick={() => setShowResetPassword((v) => !v)}
                        className="absolute inset-y-0 right-0 px-3 flex items-center text-white/45 hover:text-white/80"
                        title={showResetPassword ? "Hide password" : "Show password"}
                      >
                        {showResetPassword ? (
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
                          </svg>
                        ) : (
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-4.477 0-8.268-2.943-9.542-7z" />
                          </svg>
                        )}
                      </button>
                    </div>
                    <button type="button" onClick={resetStaffPassword} className={`${tpBtnSm} shrink-0`}>
                      Save
                    </button>
                  </div>
                ) : null}
              </div>
            ))}
            {staffList.length === 0 ? <p className="p-4 text-white/40 text-sm">No employees yet</p> : null}
          </div>
        </div>
      </div>

      {!isViewOnly ? (
      <div className="border border-red-500/25 rounded-xl overflow-hidden bg-red-500/[0.04]">
        <button
          type="button"
          onClick={() => {
            setPurgeOpen((v) => {
              if (v) {
                setPurgeUnlocked(false);
                setPurgeConfirmText("");
              }
              return !v;
            });
          }}
          className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left hover:bg-red-500/5 transition"
        >
          <div>
            <p className="text-red-800 text-sm font-semibold">Danger zone, delete tasks</p>
            <p className="text-white/35 text-xs mt-0.5">
              Separate from export. Collapsed by default to prevent accidental deletes.
            </p>
          </div>
          <span className="text-red-300/80 text-xs shrink-0">{purgeOpen ? "Hide" : "Show"}</span>
        </button>

        {purgeOpen ? (
          <div className="px-4 pb-4 space-y-3 border-t border-red-500/20 pt-3">
            {!purgeUnlocked ? (
              <div className="space-y-3">
                <p className="text-sm text-white/70 leading-relaxed">
                  This permanently removes employee tasks from the database for a day, range, or full
                  month. Export a PDF first if you need a record.
                </p>
                <button
                  type="button"
                  onClick={() => setPurgeUnlocked(true)}
                  className={tpBtnMd}
                >
                  I understand, unlock delete tools
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: "month" as const, label: "Full month" },
                      { id: "day" as const, label: "Selected day" },
                      { id: "range" as const, label: "Date range" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setPurgeMode(opt.id)}
                      className={tpBtnToggle(purgeMode === opt.id)}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
                  <div className="md:col-span-2 xl:col-span-2">
                    <label className="block text-white/40 text-[11px] mb-1">Employee</label>
                    <select
                      className={input}
                      value={purgeStaffId}
                      onChange={(e) => setPurgeStaffId(e.target.value)}
                    >
                      <option value="" className="bg-[#0a0a1a]">
                        Select employee…
                      </option>
                      {activeStaff.map((s) => (
                        <option key={s.id} value={s.id} className="bg-[#0a0a1a]">
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {purgeMode === "month" ? (
                    <div className="md:col-span-2 xl:col-span-2 flex items-end">
                      <p className="text-sm text-white/70 pb-2">
                        Calendar month:{" "}
                        <span className="text-white font-medium">
                          {new Date(year, month - 1, 1).toLocaleString("en-CA", {
                            month: "long",
                            year: "numeric",
                          })}
                        </span>
                      </p>
                    </div>
                  ) : null}

                  {purgeMode === "day" ? (
                    <div>
                      <label className="block text-white/40 text-[11px] mb-1">Date</label>
                      <input
                        className={input}
                        type="date"
                        value={purgeDate}
                        onChange={(e) => setPurgeDate(e.target.value)}
                      />
                    </div>
                  ) : null}

                  {purgeMode === "range" ? (
                    <>
                      <div>
                        <label className="block text-white/40 text-[11px] mb-1">From</label>
                        <input
                          className={input}
                          type="date"
                          value={purgeFrom}
                          onChange={(e) => setPurgeFrom(e.target.value)}
                        />
                      </div>
                      <div>
                        <label className="block text-white/40 text-[11px] mb-1">To</label>
                        <input
                          className={input}
                          type="date"
                          value={purgeTo}
                          onChange={(e) => setPurgeTo(e.target.value)}
                        />
                      </div>
                    </>
                  ) : null}
                </div>

                <div>
                  <label className="block text-white/40 text-[11px] mb-1">
                    Type DELETE to enable the delete button
                  </label>
                  <input
                    className={input}
                    value={purgeConfirmText}
                    onChange={(e) => setPurgeConfirmText(e.target.value)}
                    placeholder="DELETE"
                    autoComplete="off"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={
                      purging ||
                      activeStaff.length === 0 ||
                      purgeConfirmText.trim().toUpperCase() !== "DELETE"
                    }
                    onClick={() => void purgeProgress()}
                    className={tpBtnMd}
                  >
                    {purging ? "Deleting…" : "Delete tasks from database"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPurgeUnlocked(false);
                      setPurgeConfirmText("");
                      setPurgeOpen(false);
                    }}
                    className={tpBtnSm}
                  >
                    Lock &amp; close
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : null}
      </div>
      ) : null}

      {previewStaff ? (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-2 sm:p-4">
          <button
            type="button"
            aria-label="Close employee panel"
            className="absolute inset-0 bg-black/55 backdrop-blur-[2px]"
            onClick={() => setPreviewStaff(null)}
          />
          <div className="relative z-10 w-full max-w-[1400px] h-[min(94vh,920px)] rounded-2xl overflow-hidden border border-white/15 shadow-2xl">
            <WorkflowApp
              user={{
                id: previewStaff.id,
                name: previewStaff.name,
                email: previewStaff.email,
                role: previewStaff.role,
                color: previewStaff.color,
              }}
              mode="admin-preview"
              onClose={() => setPreviewStaff(null)}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}

