export function existingPortalAccountError(existing: {
  email: string;
  role: string;
  status: string;
  org: { name: string };
}): string {
  if (existing.status === "invited") {
    return `${existing.email} already has a pending invitation on ${existing.org.name} as ${existing.role}. Cancel that invitation first, or resend it.`;
  }
  if (existing.status === "disabled") {
    return `${existing.email} belongs to a disabled ${existing.role} login on ${existing.org.name}. Restore that access, or use a different email.`;
  }
  return `${existing.email} already has a portal account on ${existing.org.name} as ${existing.role}. Use a different email.`;
}

export function orgAccessClosed(status: string): boolean {
  return status === "suspended" || status === "archived";
}
