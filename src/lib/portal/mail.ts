import { sendMail } from "@/lib/mail";
import { SITE_URL } from "@/lib/company";

function portalBase(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL || SITE_URL).replace(/\/$/, "");
}

export async function sendPortalInviteEmail(opts: {
  to: string;
  name: string;
  token: string;
}): Promise<void> {
  const url = `${portalBase()}/portal/invite?token=${encodeURIComponent(opts.token)}`;
  await sendMail({
    to: opts.to,
    subject: "Your VynTech Solutions client portal invitation",
    text: `Hello ${opts.name},\n\nYour client portal is ready. Set your password here:\n${url}\n\nThis link expires in 7 days.\n\nVynTech Solutions`,
    html: `<p>Hello ${opts.name},</p><p>Your VynTech Solutions client portal is ready.</p><p><a href="${url}">Set your password and sign in</a></p><p>This link expires in 7 days.</p><p>VynTech Solutions</p>`,
  });
}

export async function sendPortalResetEmail(opts: {
  to: string;
  name: string;
  token: string;
}): Promise<void> {
  const url = `${portalBase()}/portal/reset?token=${encodeURIComponent(opts.token)}`;
  await sendMail({
    to: opts.to,
    subject: "Reset your VynTech client portal password",
    text: `Hello ${opts.name},\n\nReset your password here:\n${url}\n\nThis link expires in 2 hours.\n\nVynTech Solutions`,
    html: `<p>Hello ${opts.name},</p><p><a href="${url}">Reset your client portal password</a></p><p>This link expires in 2 hours.</p>`,
  });
}

export async function sendPortalMagicEmail(opts: {
  to: string;
  name: string;
  token: string;
}): Promise<void> {
  const url = `${portalBase()}/portal/login?magic=${encodeURIComponent(opts.token)}`;
  await sendMail({
    to: opts.to,
    subject: "Your VynTech client portal sign-in link",
    text: `Hello ${opts.name},\n\nSign in here:\n${url}\n\nThis link expires in 30 minutes and can be used once.\n\nVynTech Solutions`,
    html: `<p>Hello ${opts.name},</p><p><a href="${url}">Sign in to your client portal</a></p><p>This link expires in 30 minutes and can be used once.</p>`,
  });
}

export async function sendPortalMfaEmail(opts: {
  to: string;
  name: string;
  code: string;
}): Promise<void> {
  await sendMail({
    to: opts.to,
    subject: "Your VynTech client portal security code",
    text: `Hello ${opts.name},\n\nYour security code is ${opts.code}. It expires in 10 minutes.\n\nVynTech Solutions`,
    html: `<p>Hello ${opts.name},</p><p>Your security code is <strong>${opts.code}</strong>.</p><p>It expires in 10 minutes.</p>`,
  });
}

export function inviteUrl(token: string): string {
  return `${portalBase()}/portal/invite?token=${encodeURIComponent(token)}`;
}
