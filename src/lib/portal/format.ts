export const PORTAL_ADDRESS = "55 Village Centre Pl #200, Mississauga, ON L4Z 1V9";

export function formatPortalDate(value: Date | string | null | undefined): string {
  if (!value) return "Not recorded";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "Not recorded";
  return new Intl.DateTimeFormat("en-CA", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function formatCad(amount: number): string {
  return new Intl.NumberFormat("en-CA", {
    style: "currency",
    currency: "CAD",
  }).format(amount);
}

export function formatPortalDateTime(value: Date | string | null | undefined): string {
  if (!value) return "Not recorded";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "Not recorded";
  return new Intl.DateTimeFormat("en-CA", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "America/Toronto",
  }).format(date);
}

export function formatPortalHeadlineDate(value = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "America/Toronto",
  }).format(value);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.ceil(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function portalInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "VT";
  return parts.slice(0, 2).map((part) => part[0]?.toUpperCase() || "").join("");
}

export function daysUntil(value: Date | string | null | undefined, now = new Date()): number | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return Math.ceil((date.getTime() - now.getTime()) / (24 * 60 * 60 * 1000));
}

export function ownershipLabel(status: string, propertyStatus: string): string {
  if (propertyStatus === "suspended_service") return "Service suspended";
  if (status === "owned" || propertyStatus === "owned_managed" || propertyStatus === "paid_pending_handover") return "In delivery";
  return "In delivery";
}

export function roleLabel(role: string): string {
  if (role === "owner") return "Owner";
  if (role === "billing") return "Billing";
  if (role === "technical") return "Technical";
  if (role === "viewer") return "Viewer";
  return role;
}

export function statusLabel(status: string): string {
  return status
    .replace(/_/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export const PORTAL_SERVICES = [
  { value: "web-development", label: "Web Development", noun: "Website" },
  { value: "mobile-app-development", label: "Mobile App Development", noun: "Mobile app" },
  { value: "cloud-solutions", label: "Cloud Solutions", noun: "Cloud environment" },
  { value: "ai-ml-solutions", label: "AI Integration Services", noun: "AI integration" },
  { value: "devops-cicd", label: "DevOps & CI/CD", noun: "DevOps setup" },
  { value: "ui-ux-design", label: "UI/UX Design", noun: "Design project" },
  { value: "ecommerce-solutions", label: "E-commerce Solutions", noun: "Online store" },
  { value: "custom-software-development", label: "Custom Software Development", noun: "Software" },
  { value: "seo-digital-marketing", label: "SEO/Digital Marketing", noun: "Marketing project" },
  { value: "maintenance-support", label: "Maintenance & Support", noun: "Maintained product" },
] as const;

export type PortalServiceType = (typeof PORTAL_SERVICES)[number]["value"];

const WEB_PLATFORMS = [
  { value: "custom", label: "Custom code" },
  { value: "nextjs", label: "Next.js" },
  { value: "react", label: "React" },
  { value: "vue", label: "Vue.js" },
  { value: "nuxt", label: "Nuxt" },
  { value: "wordpress", label: "WordPress" },
  { value: "drupal", label: "Drupal" },
  { value: "headless_cms", label: "Headless CMS" },
  { value: "webflow", label: "Webflow" },
  { value: "laravel", label: "Laravel" },
  { value: "php", label: "PHP" },
  { value: "nodejs", label: "Node.js" },
  { value: "other", label: "Other" },
] as const;

const ECOMMERCE_PLATFORMS = [
  { value: "shopify", label: "Shopify" },
  { value: "shopify_plus", label: "Shopify Plus" },
  { value: "woocommerce", label: "WooCommerce" },
  { value: "magento", label: "Magento" },
  { value: "headless_ecommerce", label: "Headless ecommerce" },
  { value: "custom", label: "Custom code" },
  { value: "nextjs", label: "Next.js" },
  { value: "other", label: "Other" },
] as const;

export const PORTAL_PLATFORM_GROUPS_BY_SERVICE: Record<string, Array<{ label: string; options: Array<{ value: string; label: string }> }>> = {
  "web-development": [
    { label: "Websites", options: [...WEB_PLATFORMS] },
  ],
  "mobile-app-development": [
    {
      label: "Mobile",
      options: [
        { value: "react_native", label: "React Native" },
        { value: "flutter", label: "Flutter" },
        { value: "swift", label: "Swift" },
        { value: "kotlin", label: "Kotlin" },
        { value: "expo", label: "Expo" },
        { value: "other", label: "Other" },
      ],
    },
  ],
  "cloud-solutions": [
    {
      label: "Cloud",
      options: [
        { value: "aws", label: "AWS" },
        { value: "azure", label: "Azure" },
        { value: "google_cloud", label: "Google Cloud" },
        { value: "other", label: "Other" },
      ],
    },
  ],
  "ai-ml-solutions": [
    {
      label: "AI",
      options: [
        { value: "chatbot", label: "Chatbot" },
        { value: "automation", label: "Automation" },
        { value: "custom", label: "Custom integration" },
        { value: "other", label: "Other" },
      ],
    },
  ],
  "devops-cicd": [
    {
      label: "DevOps",
      options: [
        { value: "cicd", label: "CI/CD pipeline" },
        { value: "docker", label: "Docker" },
        { value: "kubernetes", label: "Kubernetes" },
        { value: "other", label: "Other" },
      ],
    },
  ],
  "ui-ux-design": [
    {
      label: "Design",
      options: [
        { value: "figma", label: "Figma" },
        { value: "other", label: "Other" },
      ],
    },
  ],
  "ecommerce-solutions": [
    { label: "Ecommerce", options: [...ECOMMERCE_PLATFORMS] },
  ],
  "custom-software-development": [
    {
      label: "Software",
      options: [
        { value: "custom", label: "Custom code" },
        { value: "nextjs", label: "Next.js" },
        { value: "react", label: "React" },
        { value: "laravel", label: "Laravel" },
        { value: "php", label: "PHP" },
        { value: "nodejs", label: "Node.js" },
        { value: "other", label: "Other" },
      ],
    },
  ],
  "seo-digital-marketing": [
    {
      label: "Site platform",
      options: [
        { value: "wordpress", label: "WordPress" },
        { value: "shopify", label: "Shopify" },
        { value: "custom", label: "Custom code" },
        { value: "other", label: "Other" },
      ],
    },
  ],
  "maintenance-support": [
    {
      label: "Product",
      options: [
        ...WEB_PLATFORMS,
        { value: "shopify", label: "Shopify" },
        { value: "woocommerce", label: "WooCommerce" },
        { value: "react_native", label: "React Native" },
        { value: "flutter", label: "Flutter" },
      ],
    },
  ],
};

export const PORTAL_PLATFORM_GROUPS = PORTAL_PLATFORM_GROUPS_BY_SERVICE["web-development"];

export const PORTAL_PLATFORMS = Object.values(PORTAL_PLATFORM_GROUPS_BY_SERVICE)
  .flatMap((groups) => groups.flatMap((group) => group.options))
  .filter((item, index, list) => list.findIndex((entry) => entry.value === item.value) === index);

export function isPortalService(value: string): boolean {
  return PORTAL_SERVICES.some((item) => item.value === value);
}

export function serviceLabel(serviceType: string): string {
  return PORTAL_SERVICES.find((item) => item.value === serviceType)?.label || "Service";
}

export function projectNoun(serviceType: string): string {
  return PORTAL_SERVICES.find((item) => item.value === serviceType)?.noun || "Project";
}

export function platformsForService(serviceType: string) {
  return (PORTAL_PLATFORM_GROUPS_BY_SERVICE[serviceType] || PORTAL_PLATFORM_GROUPS).flatMap((group) => group.options);
}

export function defaultPlatformForService(serviceType: string): string {
  return platformsForService(serviceType)[0]?.value || "custom";
}

export function isPortalPlatform(value: string): boolean {
  return PORTAL_PLATFORMS.some((item) => item.value === value);
}

export function isPlatformForService(serviceType: string, platform: string): boolean {
  return platformsForService(serviceType).some((item) => item.value === platform);
}

export function isHostedStorePlatform(platform: string): boolean {
  return platform === "shopify" || platform === "shopify_plus";
}

export function serviceUsesDomain(serviceType: string): boolean {
  return ["web-development", "ecommerce-solutions", "custom-software-development", "maintenance-support"].includes(serviceType);
}

export function serviceUsesEmail(serviceType: string): boolean {
  return ["web-development", "ecommerce-solutions", "custom-software-development", "maintenance-support"].includes(serviceType);
}

export function serviceUsesHosting(serviceType: string): boolean {
  return !["ui-ux-design", "seo-digital-marketing"].includes(serviceType);
}

export function serviceUsesBackup(serviceType: string): boolean {
  return serviceType !== "ui-ux-design" && serviceType !== "seo-digital-marketing";
}

export function isSeoService(serviceType: string | null | undefined): boolean {
  return serviceType === "seo-digital-marketing";
}

export function hostingAccessNote(input: {
  serviceType: string;
  platformType: string;
  managedHosting: boolean;
}): string | null {
  if (!input.managedHosting || !serviceUsesHosting(input.serviceType)) return null;
  if (isHostedStorePlatform(input.platformType)) {
    return "Store files and theme access stay in the Shopify admin VynTech manages with you.";
  }
  return "Website source, database, and backups are available in the hosting control panel VynTech provided.";
}

export function resolvePortalProperty<T extends { id: string; serviceType: string; domainName?: string | null; emailIncluded?: boolean }>(
  properties: T[],
  selected: T | null,
  mode: "delivery" | "seo" | "domain" | "email"
): T | null {
  if (properties.length === 0) return null;
  if (mode === "seo") {
    if (selected && isSeoService(selected.serviceType)) return selected;
    return properties.find((item) => isSeoService(item.serviceType)) || selected;
  }
  if (mode === "delivery") {
    if (selected && !isSeoService(selected.serviceType)) return selected;
    return properties.find((item) => !isSeoService(item.serviceType)) || selected;
  }
  if (mode === "domain") {
    if (selected && (serviceUsesDomain(selected.serviceType) || selected.domainName)) return selected;
    return properties.find((item) => serviceUsesDomain(item.serviceType) || item.domainName) || selected;
  }
  if (selected && (serviceUsesEmail(selected.serviceType) || selected.emailIncluded)) return selected;
  return properties.find((item) => serviceUsesEmail(item.serviceType) || item.emailIncluded) || selected;
}

export const CREATE_MANAGER_PROJECT = "__create__";

export function platformLabel(platform: string): string {
  return PORTAL_PLATFORMS.find((item) => item.value === platform)?.label || "Other platform";
}

export function defaultCapabilities(platform: string, serviceType = "web-development") {
  const mailbox = serviceUsesEmail(serviceType);
  const domain = serviceUsesDomain(serviceType);
  if (isHostedStorePlatform(platform)) {
    return {
      capSourceExport: false,
      capDatabaseExport: false,
      capMailboxExport: mailbox,
      capDomainTransfer: domain,
      capPlatformOwnerTransfer: true,
    };
  }
  if (serviceType === "mobile-app-development") {
    return {
      capSourceExport: true,
      capDatabaseExport: true,
      capMailboxExport: false,
      capDomainTransfer: false,
      capPlatformOwnerTransfer: true,
    };
  }
  if (serviceType === "ui-ux-design") {
    return {
      capSourceExport: true,
      capDatabaseExport: false,
      capMailboxExport: false,
      capDomainTransfer: false,
      capPlatformOwnerTransfer: false,
    };
  }
  if (serviceType === "seo-digital-marketing") {
    return {
      capSourceExport: false,
      capDatabaseExport: false,
      capMailboxExport: false,
      capDomainTransfer: domain,
      capPlatformOwnerTransfer: false,
    };
  }
  return {
    capSourceExport: true,
    capDatabaseExport: serviceType !== "cloud-solutions" && serviceType !== "devops-cicd",
    capMailboxExport: mailbox,
    capDomainTransfer: domain,
    capPlatformOwnerTransfer: platform === "webflow",
  };
}
