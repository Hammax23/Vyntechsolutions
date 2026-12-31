export const SEO_BOARD_SOURCE = "seo";
export const TEAM_PROGRESS_SOURCE = "team_progress";

export const STAFF_ROLES = ["employee", "team_lead"] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

export const RETAINER_STATUSES = ["onboarding", "active", "paused", "ended"] as const;
export type RetainerStatus = (typeof RETAINER_STATUSES)[number];

export const ITEM_STATUSES = ["draft", "submitted", "returned", "published", "unpublished"] as const;
export type ItemStatus = (typeof ITEM_STATUSES)[number];

export const REVIEW_STATUSES = ["draft", "submitted", "returned", "published", "decided"] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

export const SEO_ITEM_TYPES = ["report", "progress", "review", "deliverable"] as const;
export type SeoItemType = (typeof SEO_ITEM_TYPES)[number];

export const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

export function isStaffRole(value: string): value is StaffRole {
  return value === "employee" || value === "team_lead";
}

export function isRetainerStatus(value: string): value is RetainerStatus {
  return (RETAINER_STATUSES as readonly string[]).includes(value);
}

export function isSeoItemType(value: string): value is SeoItemType {
  return (SEO_ITEM_TYPES as readonly string[]).includes(value);
}

export function isMonthKey(value: string): boolean {
  return MONTH_RE.test(value);
}

export function retainerLabel(status: string): string {
  if (status === "onboarding") return "Onboarding";
  if (status === "active") return "Active";
  if (status === "paused") return "Paused";
  if (status === "ended") return "Ended";
  return status.replace(/_/g, " ");
}

export function monthLabel(month: string): string {
  const [year, mon] = month.split("-").map(Number);
  if (!year || !mon) return month;
  return new Intl.DateTimeFormat("en-CA", { month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(Date.UTC(year, mon - 1, 1))
  );
}

export function currentTorontoMonth(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Toronto",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(now);
  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  return `${year}-${month}`;
}

export function previousMonthKey(month: string): string {
  const [year, mon] = month.split("-").map(Number);
  if (!year || !mon) return month;
  const date = new Date(Date.UTC(year, mon - 2, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function engagementAcceptsDelivery(status: string): boolean {
  return status === "onboarding" || status === "active";
}
