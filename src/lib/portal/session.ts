/**
 * HttpOnly cookie session for the customer portal. Separate from staff sessions.
 */

const COOKIE_NAME = "portal_session";
const MAX_AGE_SEC = 60 * 60 * 8;

export type CustomerRole = "owner" | "billing" | "technical" | "viewer";

export type PortalSessionPayload = {
  sub: string;
  email: string;
  name: string;
  role: CustomerRole;
  orgId: string;
  sid: string;
  exp: number;
};

function getSecret(): string {
  return (
    process.env.PORTAL_SESSION_SECRET ||
    process.env.ADMIN_SESSION_SECRET ||
    process.env.WORKFLOW_SECRET ||
    "vyntech-portal-dev-secret-change-me"
  );
}

function toBufferSource(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

function toBase64Url(bytes: Uint8Array): string {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(bytes)
      .toString("base64")
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/g, "");
  }
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(input: string): Uint8Array {
  const base = input.replace(/-/g, "+").replace(/_/g, "/");
  const pad = (4 - (base.length % 4)) % 4;
  const padded = base + "=".repeat(pad);
  if (typeof Buffer !== "undefined") {
    return new Uint8Array(Buffer.from(padded, "base64"));
  }
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function hmacKey(): Promise<CryptoKey> {
  const enc = toBufferSource(new TextEncoder().encode(getSecret()));
  return crypto.subtle.importKey("raw", enc, { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
    "verify",
  ]);
}

export function isCustomerRole(value: string): value is CustomerRole {
  return value === "owner" || value === "billing" || value === "technical" || value === "viewer";
}

export async function signPortalSession(
  payload: Omit<PortalSessionPayload, "exp">
): Promise<string> {
  const full: PortalSessionPayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + MAX_AGE_SEC,
  };
  const body = toBase64Url(new TextEncoder().encode(JSON.stringify(full)));
  const key = await hmacKey();
  const sig = await crypto.subtle.sign("HMAC", key, toBufferSource(new TextEncoder().encode(body)));
  return `${body}.${toBase64Url(new Uint8Array(sig))}`;
}

export async function verifyPortalSession(
  token: string | undefined | null
): Promise<PortalSessionPayload | null> {
  if (!token || !token.includes(".")) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  try {
    const key = await hmacKey();
    const ok = await crypto.subtle.verify(
      "HMAC",
      key,
      toBufferSource(fromBase64Url(sig)),
      toBufferSource(new TextEncoder().encode(body))
    );
    if (!ok) return null;
    const json = JSON.parse(new TextDecoder().decode(fromBase64Url(body))) as PortalSessionPayload;
    if (!json?.sub || !json?.sid || !json?.orgId || !json?.role || !json.exp) return null;
    if (json.exp < Math.floor(Date.now() / 1000)) return null;
    if (!isCustomerRole(json.role)) return null;
    return json;
  } catch {
    return null;
  }
}

export function portalPendingCookieName(): string {
  return "portal_2fa";
}

export async function signPortalPending(userId: string): Promise<string> {
  const payload = { sub: userId, kind: "2fa", exp: Math.floor(Date.now() / 1000) + 10 * 60 };
  const body = toBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const key = await hmacKey();
  const sig = await crypto.subtle.sign("HMAC", key, toBufferSource(new TextEncoder().encode(body)));
  return `${body}.${toBase64Url(new Uint8Array(sig))}`;
}

export async function verifyPortalPending(token: string | undefined | null): Promise<string | null> {
  if (!token || !token.includes(".")) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  try {
    const key = await hmacKey();
    const ok = await crypto.subtle.verify(
      "HMAC",
      key,
      toBufferSource(fromBase64Url(sig)),
      toBufferSource(new TextEncoder().encode(body))
    );
    if (!ok) return null;
    const json = JSON.parse(new TextDecoder().decode(fromBase64Url(body))) as { sub?: string; kind?: string; exp?: number };
    if (json.kind !== "2fa" || !json.sub || !json.exp || json.exp < Math.floor(Date.now() / 1000)) return null;
    return json.sub;
  } catch {
    return null;
  }
}

export function portalCookieName(): string {
  return COOKIE_NAME;
}

export function portalCookieMaxAge(): number {
  return MAX_AGE_SEC;
}

export function portalCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE_SEC,
  };
}
