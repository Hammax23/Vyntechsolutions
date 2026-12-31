import { sendMail } from "@/lib/mail";
import { SITE_URL } from "@/lib/company";

function portalBase(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL || SITE_URL).replace(/\/$/, "");
}

export async function sendSeoPublishedEmail(opts: {
  to: string;
  name: string;
  orgName: string;
  title: string;
  detail: string;
}): Promise<void> {
  const url = `${portalBase()}/portal/seo`;
  await sendMail({
    to: opts.to,
    subject: opts.title,
    text: `Hello ${opts.name},\n\n${opts.detail}\n\nOpen your client portal:\n${url}\n\nVynTech Solutions`,
    html: `<p>Hello ${opts.name},</p><p>${opts.detail}</p><p><a href="${url}">Open your client portal</a></p><p>VynTech Solutions</p>`,
  });
}
