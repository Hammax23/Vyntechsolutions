"use client";

import { useEffect, useState } from "react";

export type WorkflowTheme = "dark" | "light";

const KEY = "vyntech-workflow-theme";

export function useWorkflowTheme() {
  const [theme, setTheme] = useState<WorkflowTheme>("dark");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const stored = localStorage.getItem(KEY);
    if (stored === "light" || stored === "dark") setTheme(stored);
    setReady(true);
  }, []);

  const toggle = () => {
    setTheme((prev) => {
      const next = prev === "dark" ? "light" : "dark";
      localStorage.setItem(KEY, next);
      return next;
    });
  };

  return { theme, toggle, ready, isDark: theme === "dark" };
}

export function workflowUi(isDark: boolean) {
  if (isDark) {
    return {
      page: "bg-[#030014] text-white",
      header: "bg-[#030014]/90 border-white/10",
      muted: "text-white/45",
      faint: "text-white/30",
      card: "bg-white/[0.04] border-white/10",
      cardHover: "hover:border-white/25 hover:bg-white/[0.07]",
      input:
        "w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-white text-sm placeholder-white/30 outline-none focus:border-white/40 focus:ring-2 focus:ring-white/10 transition",
      option: "bg-[#0a0a1a]",
      btnGhost: "bg-white/5 border border-white/10 text-white/70 hover:bg-white/10 hover:text-white",
      /** Black / white primary actions (tabs, create, etc.) — wf-btn survives admin light remap */
      btnPrimary:
        "wf-btn inline-flex items-center justify-center bg-white text-[#030014] border border-white font-medium hover:bg-slate-100 disabled:opacity-50 transition",
      btnActive: "wf-btn wf-btn--active bg-white text-[#030014] shadow border border-white",
      progress: "bg-white/10",
      progressFill: "bg-white",
      empty: "border-dashed border-white/15 bg-white/[0.02]",
      navIdle: "wf-nav-idle bg-white/5 text-white/55 hover:bg-white/10",
      dayPanel: "bg-white/[0.06] border border-white/15",
      dayStat: "text-white",
      link: "text-white/80 hover:text-white hover:underline",
      ringDay: "ring-2 ring-white",
      badge: "wf-btn-badge bg-black/20 text-[#030014]",
      badgeIdle: "wf-btn-badge bg-white text-[#030014]",
    };
  }
  return {
    page: "bg-slate-100 text-slate-900",
    header: "bg-white/90 border-slate-200",
    muted: "text-slate-500",
    faint: "text-slate-400",
    card: "bg-white border-slate-200 shadow-sm",
    cardHover: "hover:border-slate-400 hover:shadow-md",
    input:
      "w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-slate-900 text-sm placeholder-slate-400 outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 transition",
    option: "bg-white",
    btnGhost: "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900",
    btnPrimary:
      "wf-btn inline-flex items-center justify-center bg-slate-900 text-white border border-slate-900 font-medium hover:bg-black disabled:opacity-50 transition",
    btnActive: "wf-btn wf-btn--active bg-slate-900 text-white shadow border border-slate-900",
    progress: "bg-slate-200",
    progressFill: "bg-slate-900",
    empty: "border-dashed border-slate-300 bg-white",
    navIdle: "wf-nav-idle bg-white text-slate-500 hover:bg-slate-50 border border-slate-200",
    dayPanel: "bg-slate-50 border border-slate-200",
    dayStat: "text-slate-900",
    link: "text-slate-800 hover:text-black hover:underline",
    ringDay: "ring-2 ring-slate-900",
    badge: "wf-btn-badge bg-white/25 text-white",
    badgeIdle: "wf-btn-badge bg-slate-900 text-white animate-pulse",
  };
}
