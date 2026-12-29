const GHL_API_BASE = "https://services.leadconnectorhq.com";

const FIELD = {
  companyName: "iY00fwiTbHbJELi8SrM7",
  companyWebsite: "KdprsvTWDjUBzd5rKHCZ",
  region: "yMn3DldtUZkKXatDHkKy",
  budget: "QYR4cl8MVMZ0OoiDHq7H",
  timeline: "cX63OKTxXH7wUmanr4r7",
  services: "3roCK9opUkEo4En3Q4tX",
  projectDetails: "vMtuh74UnbJi4W2Ev0r4",
  leadSource: "aKuP9nFjTPVxGLfYQZQu",
} as const;

const SERVICE_OPTIONS = [
  "Web Development",
  "Mobile App Development",
  "Cloud Solutions",
  "AI Integration Services",
  "DevOps & CI/CD",
  "UI/UX Design",
  "E-commerce Solutions",
  "Custom Software Development",
  "SEO/Digital Marketing",
  "Maintenance & Support",
  "Tax & Accounting Services",
  "Other IT Services",
] as const;

const SERVICE_ALIASES: Record<string, (typeof SERVICE_OPTIONS)[number]> = {
  "web development": "Web Development",
  "web-development": "Web Development",
  "mobile app development": "Mobile App Development",
  "mobile-app-development": "Mobile App Development",
  "cloud solutions": "Cloud Solutions",
  "cloud-solutions": "Cloud Solutions",
  "ai/ml solutions": "AI Integration Services",
  "ai integration services": "AI Integration Services",
  "ai-ml-solutions": "AI Integration Services",
  "devops & ci/cd": "DevOps & CI/CD",
  "devops-cicd": "DevOps & CI/CD",
  "ui/ux design": "UI/UX Design",
  "ui-ux-design": "UI/UX Design",
  "e-commerce solutions": "E-commerce Solutions",
  "ecommerce solutions": "E-commerce Solutions",
  "ecommerce-solutions": "E-commerce Solutions",
  "custom software development": "Custom Software Development",
  "custom-software-development": "Custom Software Development",
  "seo/digital marketing": "SEO/Digital Marketing",
  "seo-digital-marketing": "SEO/Digital Marketing",
  "maintenance & support": "Maintenance & Support",
  "maintenance-support": "Maintenance & Support",
  "tax & accounting services": "Tax & Accounting Services",
  "tax-accounting": "Tax & Accounting Services",
  "other it services": "Other IT Services",
};

const BUDGET_MAP: Record<string, string> = {
  "under $10,000": "Under $10,000",
  "$10,000 to $25,000": "$10,000 – $25,000",
  "$10,000 – $25,000": "$10,000 – $25,000",
  "$10,000 - $25,000": "$10,000 – $25,000",
  "$25,000 to $50,000": "$25,000 – $50,000",
  "$25,000 – $50,000": "$25,000 – $50,000",
  "$25,000 - $50,000": "$25,000 – $50,000",
  "$50,000 to $100,000": "$50,000 – $100,000",
  "$50,000 – $100,000": "$50,000 – $100,000",
  "$50,000 - $100,000": "$50,000 – $100,000",
  "$100,000 to $250,000": "$100,000+",
  "$250,000+": "$100,000+",
  "$100,000+": "$100,000+",
};

const TIMELINE_MAP: Record<string, string> = {
  asap: "ASAP",
  "within 1 month": "Within 1 month",
  "1-3 months": "1–3 months",
  "1–3 months": "1–3 months",
  "3-6 months": "3–6 months",
  "3–6 months": "3–6 months",
  "6+ months": "6+ months",
  "not sure yet": "Not sure yet",
};

const LEAD_SOURCES: Record<string, string> = {
  google: "Google",
  referral: "Referral",
  linkedin: "LinkedIn",
  other: "Other",
};

export type QuoteLead = {
  fullName?: string;
  email?: string;
  phone?: string;
  companyName?: string;
  companyUrl?: string;
  jobTitle?: string;
  region?: string;
  budget?: string;
  timeline?: string;
  services?: string[];
  projectDetails?: string;
  hearAbout?: string;
};

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function e164Phone(value: string): string {
  const digits = value.replace(/\D/g, "");
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith("1")) return `+${digits}`;
  if (value.trim().startsWith("+") && digits.length >= 10 && digits.length <= 15) return `+${digits}`;
  return "";
}

function normalizeKey(value: string): string {
  return value.replace(/\s+/g, " ").trim().toLowerCase();
}

function mapService(value: string): string | null {
  const key = normalizeKey(value);
  if (SERVICE_ALIASES[key]) return SERVICE_ALIASES[key];
  const exact = SERVICE_OPTIONS.find((option) => normalizeKey(option) === key);
  return exact || null;
}

function websiteUrl(value: string): string | undefined {
  if (!value) return undefined;
  const candidate = /^https?:\/\//i.test(value) ? value : `https://${value}`;
  try {
    const url = new URL(candidate);
    if (url.protocol !== "http:" && url.protocol !== "https:") return undefined;
    return url.toString();
  } catch {
    return undefined;
  }
}

function splitName(fullName: string): { firstName: string; lastName: string } {
  const parts = fullName.split(/\s+/).filter(Boolean);
  return {
    firstName: parts[0] || fullName,
    lastName: parts.slice(1).join(" "),
  };
}

function buildProjectDetails(lead: QuoteLead, unmappedServices: string[]): string {
  const details = text(lead.projectDetails);
  const notes: string[] = [];
  const jobTitle = text(lead.jobTitle);
  if (jobTitle) notes.push(`Role: ${jobTitle}`);
  const services = Array.isArray(lead.services) ? lead.services.map(text).filter(Boolean) : [];
  if (services.length) notes.push(`Services requested: ${services.join(", ")}`);
  if (unmappedServices.length) notes.push(`Services not in the GHL list: ${unmappedServices.join(", ")}`);
  const budget = text(lead.budget);
  if (budget && BUDGET_MAP[normalizeKey(budget)] !== budget) notes.push(`Website budget: ${budget}`);
  const hearAbout = text(lead.hearAbout);
  if (hearAbout && !LEAD_SOURCES[normalizeKey(hearAbout)]) notes.push(`How they heard about us: ${hearAbout}`);
  if (!notes.length) return details;
  return [details, notes.join("\n")].filter(Boolean).join("\n\n");
}

type CustomFieldValue = { id: string; fieldValue: string | string[] };

function customFields(lead: QuoteLead): CustomFieldValue[] {
  const fields: CustomFieldValue[] = [];
  const companyName = text(lead.companyName);
  const companyUrl = text(lead.companyUrl);
  const region = text(lead.region);
  const budget = BUDGET_MAP[normalizeKey(text(lead.budget))];
  const timeline = TIMELINE_MAP[normalizeKey(text(lead.timeline))];
  const hearAbout = text(lead.hearAbout);
  const services = Array.isArray(lead.services) ? lead.services.map(text).filter(Boolean) : [];
  const mappedServices: string[] = [];
  const unmappedServices: string[] = [];

  for (const service of services) {
    const mapped = mapService(service);
    if (mapped) {
      if (!mappedServices.includes(mapped)) mappedServices.push(mapped);
    } else if (!unmappedServices.includes(service)) {
      unmappedServices.push(service);
    }
  }
  if (unmappedServices.length && !mappedServices.includes("Other IT Services")) {
    mappedServices.push("Other IT Services");
  }

  if (companyName) fields.push({ id: FIELD.companyName, fieldValue: companyName });
  if (companyUrl) fields.push({ id: FIELD.companyWebsite, fieldValue: companyUrl });
  if (region && !/^select region$/i.test(region)) fields.push({ id: FIELD.region, fieldValue: region });
  if (budget) fields.push({ id: FIELD.budget, fieldValue: budget });
  if (timeline) fields.push({ id: FIELD.timeline, fieldValue: timeline });
  if (mappedServices.length) fields.push({ id: FIELD.services, fieldValue: mappedServices });
  const projectDetails = buildProjectDetails(lead, unmappedServices);
  if (projectDetails) fields.push({ id: FIELD.projectDetails, fieldValue: projectDetails });
  if (hearAbout) {
    fields.push({
      id: FIELD.leadSource,
      fieldValue: LEAD_SOURCES[normalizeKey(hearAbout)] || "Other",
    });
  }
  return fields;
}

async function ghlRequest(
  path: string,
  version: string,
  init: RequestInit
): Promise<{ ok: boolean; status: number; body: string }> {
  const token = process.env.GHL_API_TOKEN || "";
  const response = await fetch(`${GHL_API_BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      Version: version,
      Accept: "application/json",
      "Content-Type": "application/json",
      ...(init.headers || {}),
    },
    signal: AbortSignal.timeout(8000),
  });
  const body = await response.text();
  return { ok: response.ok, status: response.status, body };
}

function contactIdFrom(body: string): string {
  try {
    const parsed = JSON.parse(body) as { contact?: { id?: string }; id?: string };
    return text(parsed.contact?.id || parsed.id);
  } catch {
    return "";
  }
}

export async function syncQuoteToGhl(lead: QuoteLead): Promise<void> {
  const token = process.env.GHL_API_TOKEN || "";
  const workflowId = process.env.GHL_WORKFLOW_ID || "";
  const email = text(lead.email);
  const fullName = text(lead.fullName);
  if (!token || !workflowId || !email) {
    console.error("GHL quote sync skipped: missing token, workflow, or email");
    return;
  }

  const { firstName, lastName } = splitName(fullName || email);
  const phone = text(lead.phone);
  const companyName = text(lead.companyName);
  const website = websiteUrl(text(lead.companyUrl));

  const payload: Record<string, unknown> = {
    firstName,
    lastName,
    name: fullName || email,
    email,
    source: "Website Quote",
    customFields: customFields(lead),
  };
  const normalizedPhone = e164Phone(phone);
  if (normalizedPhone) payload.phone = normalizedPhone;
  if (companyName) payload.companyName = companyName;
  if (website) payload.website = website;

  let upsert = await ghlRequest("/contacts/upsert", "v4", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  if (!upsert.ok && upsert.status === 422 && payload.phone) {
    const withoutPhone = { ...payload };
    delete withoutPhone.phone;
    upsert = await ghlRequest("/contacts/upsert", "v4", {
      method: "POST",
      body: JSON.stringify(withoutPhone),
    });
  }
  if (!upsert.ok && upsert.status === 422) {
    const withoutServices: Record<string, unknown> = {
      ...payload,
      customFields: customFields(lead).filter((field) => field.id !== FIELD.services),
    };
    delete withoutServices.phone;
    upsert = await ghlRequest("/contacts/upsert", "v4", {
      method: "POST",
      body: JSON.stringify(withoutServices),
    });
  }
  if (!upsert.ok) {
    throw new Error(`GHL contact upsert failed (${upsert.status}): ${upsert.body.slice(0, 180)}`);
  }

  const contactId = contactIdFrom(upsert.body);
  if (!contactId) throw new Error("GHL contact upsert returned no contact id");

  let enrolled = await ghlRequest(`/contacts/${contactId}/workflow/${workflowId}`, "v4", {
    method: "POST",
    body: JSON.stringify({}),
  });
  if (!enrolled.ok) {
    enrolled = await ghlRequest(`/contacts/${contactId}/workflow/${workflowId}`, "v3", {
      method: "POST",
      body: JSON.stringify({}),
    });
  }
  if (!enrolled.ok) {
    throw new Error(`GHL workflow enrollment failed (${enrolled.status}): ${enrolled.body.slice(0, 180)}`);
  }
}
