import type { AdminRole } from "@/lib/admin-session";

export type AdminSection =
  | "quotes"
  | "projects"
  | "workflow"
  | "careers"
  | "offer_letters"
  | "invoices"
  | "client_invoices"
  | "customer_portal"
  | "seo_approvals"
  | "virtual_assistants";

const OWNER_SECTIONS: AdminSection[] = [
  "workflow",
  "quotes",
  "projects",
  "careers",
  "offer_letters",
  "client_invoices",
  "customer_portal",
  "seo_approvals",
  "invoices",
  "virtual_assistants",
];

/** VA: Team Progress is view + PDF export only (no assign / staff / purge / board writes). */
const VA_SECTIONS: AdminSection[] = ["quotes", "projects", "client_invoices", "customer_portal", "seo_approvals", "workflow"];

export function sectionsForRole(role: AdminRole): AdminSection[] {
  return role === "owner" ? [...OWNER_SECTIONS] : [...VA_SECTIONS];
}

export function defaultSectionForRole(role: AdminRole): AdminSection {
  return role === "owner" ? "workflow" : "quotes";
}

export function canAccessSection(role: AdminRole, section: string): boolean {
  return sectionsForRole(role).includes(section as AdminSection);
}

/**
 * Edge-safe path ACL for /api/admin/*
 * Public auth login/verify are handled by the caller before this runs.
 */
export function canAccessAdminApi(
  role: AdminRole,
  method: string,
  pathname: string
): boolean {
  if (role === "owner") return true;

  const path = pathname.replace(/\/+$/, "") || pathname;
  const m = method.toUpperCase();

  // Auth helpers for logged-in users
  if (path === "/api/admin/auth") {
    // login/verify are public; me/logout use POST/GET with body step — allow authenticated
    return true;
  }
  if (path === "/api/admin/presence") return m === "POST" || m === "GET";

  // Quote Requests
  if (path === "/api/admin/submissions" || path.startsWith("/api/admin/submissions/")) {
    return true;
  }

  // Project Manager + nested
  if (path === "/api/admin/projects" || path.startsWith("/api/admin/projects/")) {
    return true;
  }

  // Client invoices — VA can manage create/send; Owner-only for offline record-payment
  if (
    path === "/api/admin/billing-invoices" ||
    path.startsWith("/api/admin/billing-invoices/")
  ) {
    if (path === "/api/admin/billing-invoices/record-payment") {
      return false; // Owner only (middleware allows owner before this; VA denied)
    }
    return true;
  }

  // Customer portal — VA can operate records; owner-only actions are enforced in route handlers
  if (path === "/api/admin/portal" || path.startsWith("/api/admin/portal/")) {
    return true;
  }

  // SEO approvals — VA can view the queue; owner-only actions are enforced in route handlers
  if (path === "/api/admin/seo" || path.startsWith("/api/admin/seo/")) {
    return m === "GET" || m === "POST";
  }

  // Staff list — read only (no create / password / deactivate)
  if (path === "/api/admin/staff" || path.startsWith("/api/admin/staff/")) {
    return m === "GET";
  }

  // --- Team Progress (workflow) — view + PDF only ---
  if (path === "/api/admin/workflow/purge" || path.startsWith("/api/admin/workflow/purge/")) {
    return false;
  }
  if (path === "/api/admin/workflow/report" || path.startsWith("/api/admin/workflow/report/")) {
    return m === "POST"; // PDF export
  }
  if (
    path === "/api/admin/workflow/board-projects" ||
    path.startsWith("/api/admin/workflow/board-projects/")
  ) {
    return m === "GET";
  }
  if (
    path === "/api/admin/workflow/attachments" ||
    path.startsWith("/api/admin/workflow/attachments/")
  ) {
    return m === "GET";
  }
  if (
    path === "/api/admin/workflow/overview" ||
    path === "/api/admin/workflow/sync" ||
    path.startsWith("/api/admin/workflow/employee/")
  ) {
    return m === "GET";
  }

  // PM may still create/update workflow tasks from Project Manager
  if (path === "/api/admin/workflow/tasks" || path.startsWith("/api/admin/workflow/tasks/")) {
    return m === "GET" || m === "POST" || m === "PATCH" || m === "DELETE";
  }

  return false;
}
