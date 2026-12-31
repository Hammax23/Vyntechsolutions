export type PortalEmailPrefs = {
  approval: boolean;
  invoice: boolean;
  milestone: boolean;
  siteDown: boolean;
  weekly: boolean;
};

export const DEFAULT_EMAIL_PREFS: PortalEmailPrefs = {
  approval: true,
  invoice: true,
  milestone: true,
  siteDown: true,
  weekly: false,
};

export function parseEmailPrefs(value: unknown): PortalEmailPrefs {
  const raw = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  return {
    approval: raw.approval !== false,
    invoice: raw.invoice !== false,
    milestone: raw.milestone !== false,
    siteDown: raw.siteDown !== false,
    weekly: raw.weekly === true,
  };
}
