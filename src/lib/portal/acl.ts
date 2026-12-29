import type { CustomerRole } from "@/lib/portal/session";

export function canViewBilling(role: CustomerRole): boolean {
  return role === "owner" || role === "billing" || role === "viewer";
}

export function canViewWebsite(role: CustomerRole): boolean {
  return role === "owner" || role === "technical" || role === "viewer";
}

export function canOpenSupport(role: CustomerRole): boolean {
  return role === "owner" || role === "technical" || role === "billing";
}

export function canDownloadOwnedPackage(role: CustomerRole): boolean {
  return role === "owner";
}

export function canStartTransfer(role: CustomerRole): boolean {
  return role === "owner";
}

export function canManageUsers(role: CustomerRole): boolean {
  return role === "owner";
}

export function canUploadClientFiles(role: CustomerRole): boolean {
  return role === "owner" || role === "technical";
}
