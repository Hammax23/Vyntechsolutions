import prisma from "@/lib/prisma";
import { sendMail } from "@/lib/mail";
import { SITE_URL } from "@/lib/company";
import { loadPortalInvoices } from "@/lib/portal/data";
import { parseEmailPrefs, type PortalEmailPrefs } from "@/lib/portal/prefs";

function portalBase(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL || SITE_URL).replace(/\/$/, "");
}

export async function sendPortalNotice(opts: {
  to: string;
  name: string;
  subject: string;
  detail: string;
  href?: string;
}): Promise<void> {
  const url = `${portalBase()}${opts.href || "/portal"}`;
  await sendMail({
    to: opts.to,
    subject: opts.subject,
    text: `Hello ${opts.name},\n\n${opts.detail}\n\nOpen your client portal:\n${url}\n\nVynTech Solutions`,
    html: `<p>Hello ${opts.name},</p><p>${opts.detail}</p><p><a href="${url}">Open your client portal</a></p><p>VynTech Solutions</p>`,
  });
}

export async function notifyPortalUsers(opts: {
  orgId: string;
  pref: keyof PortalEmailPrefs;
  roles?: string[];
  skipEmails?: string[];
  subject: string;
  detail: string;
  href?: string;
}): Promise<void> {
  const users = await prisma.customerUser.findMany({
    where: {
      orgId: opts.orgId,
      status: "active",
      ...(opts.roles ? { role: { in: opts.roles } } : {}),
    },
    select: { email: true, name: true, emailPrefs: true },
  });
  const skip = new Set((opts.skipEmails || []).map((item) => item.toLowerCase()));
  for (const user of users) {
    if (skip.has(user.email.toLowerCase())) continue;
    if (!parseEmailPrefs(user.emailPrefs)[opts.pref]) continue;
    try {
      await sendPortalNotice({
        to: user.email,
        name: user.name,
        subject: opts.subject,
        detail: opts.detail,
        href: opts.href,
      });
    } catch {
      /* Keep the portal record even if one email fails. */
    }
  }
}

export async function maybeSendWeeklySummary(userId: string, orgId: string): Promise<void> {
  const user = await prisma.customerUser.findUnique({
    where: { id: userId },
    select: { email: true, name: true, emailPrefs: true },
  });
  if (!user) return;
  const prefs = parseEmailPrefs(user.emailPrefs);
  if (!prefs.weekly) return;
  const now = new Date();
  const weekday = new Intl.DateTimeFormat("en-CA", { weekday: "short", timeZone: "America/Toronto" }).format(now);
  if (weekday !== "Mon") return;
  const raw = user.emailPrefs && typeof user.emailPrefs === "object" ? (user.emailPrefs as Record<string, unknown>) : {};
  const last = typeof raw.lastWeeklySentAt === "string" ? new Date(raw.lastWeeklySentAt) : null;
  if (last && now.getTime() - last.getTime() < 6 * 24 * 60 * 60 * 1000) return;

  const [openSupport, invoices, reviews] = await Promise.all([
    prisma.customerSupportRequest.count({ where: { orgId, status: { not: "closed" } } }),
    loadPortalInvoices(orgId),
    prisma.seoReviewRequest.count({ where: { status: "published", engagement: { orgId } } }),
  ]);
  const unpaid = invoices.filter((item) => item.status !== "paid").length;
  try {
    await sendPortalNotice({
      to: user.email,
      name: user.name,
      subject: "Your weekly VynTech portal summary",
      detail: `${reviews} item${reviews === 1 ? "" : "s"} waiting for approval, ${unpaid} open invoice${unpaid === 1 ? "" : "s"}, and ${openSupport} open support request${openSupport === 1 ? "" : "s"}.`,
      href: "/portal",
    });
    await prisma.customerUser.update({
      where: { id: userId },
      data: { emailPrefs: { ...prefs, lastWeeklySentAt: now.toISOString() } },
    });
  } catch {
    /* Weekly summary is best-effort. */
  }
}
