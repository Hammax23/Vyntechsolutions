import { PROJECT_PHASES, normalizeProjectStatus, phaseLabel } from "@/lib/admin/project-workflow";
import { isSeoService, statusLabel } from "@/lib/portal/format";
import { retainerLabel } from "@/lib/seo/constants";

export type StageStep = {
  key: string;
  label: string;
  note: string;
  state: "done" | "current" | "upcoming";
};

export type PortalStage = {
  label: string;
  progress: number | null;
  source: "project_manager" | "seo_retainer" | "portal_status";
  note: string;
  status: "on_hold" | "completed" | "paused" | "ended" | "suspended" | null;
  empty: boolean;
  steps: StageStep[];
};

const PORTAL_STATUS_LABELS: Record<string, string> = {
  onboarding: "Onboarding",
  in_delivery: "In delivery",
  paid_pending_handover: "In delivery",
  owned_managed: "In delivery",
  suspended_service: "Service suspended",
  transfer_in_progress: "In delivery",
  transferred: "In delivery",
};

const WEBSITE_NOTES: Record<string, string> = {
  discovery: "Goals, audience, and project scope are being confirmed.",
  requirements: "Features and delivery requirements are being agreed.",
  design: "Screens, structure, and design direction are under review.",
  development: "Sprint delivery is in progress, with working builds shared for review.",
  testing: "Quality checks and client UAT are underway.",
  deployment: "Launch, go-live, and production checks are in progress.",
  support: "Launch support is active for the agreed window.",
};

const SEO_NOTES: Record<string, string> = {
  onboarding: "Access, baseline, and the first delivery plan are being set up.",
  active: "Monthly SEO delivery is in progress. Published updates appear after Admin approval.",
  paused: "Delivery is paused. Published history stays available.",
  ended: "Delivery has ended. Published records remain available while this account is active.",
};

const SEO_STEPS = [
  { key: "onboarding", label: "Onboarding" },
  { key: "active", label: "Active" },
];

const WEBSITE_PIPELINE_KEYS = new Set([
  "discovery",
  "requirements",
  "design",
  "development",
  "testing",
  "deployment",
  "support",
]);

export function portalStatusLabel(status: string | null | undefined): string {
  const key = String(status || "").trim();
  return PORTAL_STATUS_LABELS[key] || statusLabel(key || "in_delivery");
}

export function deliveryStage(input: {
  serviceType: string;
  propertyStatus: string;
  retainerStatus?: string | null;
  project?: { status: string; progress: number } | null;
}): PortalStage {
  if (isSeoService(input.serviceType)) {
    const current = input.retainerStatus || "onboarding";
    const paused = current === "paused";
    const ended = current === "ended";
    const pipelineCurrent = ended || paused ? "active" : current;
    const currentIndex = SEO_STEPS.findIndex((step) => step.key === pipelineCurrent);
    return {
      label: retainerLabel(current),
      progress: null,
      source: "seo_retainer",
      note: SEO_NOTES[current] || SEO_NOTES.onboarding,
      status: paused ? "paused" : ended ? "ended" : null,
      empty: false,
      steps: SEO_STEPS.map((step, index) => ({
        key: step.key,
        label: step.label,
        note: SEO_NOTES[step.key],
        state:
          paused || ended
            ? "done"
            : index < currentIndex
              ? "done"
              : index === currentIndex
                ? "current"
                : "upcoming",
      })),
    };
  }

  if (input.propertyStatus === "suspended_service") {
    return {
      label: "Service suspended",
      progress: null,
      source: "portal_status",
      note: "This service is suspended. Contact VynTech Solutions for the next step.",
      status: "suspended",
      empty: true,
      steps: [],
    };
  }

  if (input.project) {
    const current = normalizeProjectStatus(input.project.status);
    const pipeline = PROJECT_PHASES.filter((phase) => WEBSITE_PIPELINE_KEYS.has(phase.key));
    const currentIndex = pipeline.findIndex((phase) => phase.key === current);
    const completed = current === "completed";
    const onHold = current === "on_hold";
    const laterPhase = current === "seo" || current === "digital_marketing";
    return {
      label: onHold ? "On hold" : completed ? "Completed" : phaseLabel(current),
      progress: Number.isFinite(input.project.progress) ? Math.max(0, Math.min(100, input.project.progress)) : 0,
      source: "project_manager",
      note: onHold
        ? "Delivery is on hold. VynTech will resume the current stage when work restarts."
        : completed
          ? "Delivery is complete. Support and hosting records stay available in this portal."
          : laterPhase
            ? "Core delivery is complete. Follow-on work is being managed with VynTech."
            : WEBSITE_NOTES[current] || "Delivery is in progress.",
      status: onHold ? "on_hold" : completed ? "completed" : null,
      empty: false,
      steps: pipeline.map((phase, index) => ({
        key: phase.key,
        label: phase.label,
        note: WEBSITE_NOTES[phase.key],
        state: (completed || laterPhase || (!onHold && currentIndex > index)
          ? "done"
          : !onHold && phase.key === current
            ? "current"
            : "upcoming") as StageStep["state"],
      })),
    };
  }

  return {
    label: "Delivery stage pending",
    progress: null,
    source: "portal_status",
    note: "Delivery stage will appear when VynTech links the project.",
    status: null,
    empty: true,
    steps: [],
  };
}
