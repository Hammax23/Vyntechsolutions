import { createCipheriv, createDecipheriv, createHash, randomBytes } from "crypto";

function secretKey(): Buffer {
  const secret =
    process.env.PORTAL_SESSION_SECRET ||
    process.env.ADMIN_SESSION_SECRET ||
    process.env.WORKFLOW_SECRET ||
    "vyntech-portal-dev-secret-change-me";
  return createHash("sha256").update(secret).digest();
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function newToken(): string {
  return randomBytes(32).toString("hex");
}

export function newMfaCode(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", secretKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64url")}.${tag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

export function decryptSecret(payload: string | null | undefined): string | null {
  if (!payload) return null;
  const [ivPart, tagPart, dataPart] = payload.split(".");
  if (!ivPart || !tagPart || !dataPart) return null;
  try {
    const decipher = createDecipheriv("aes-256-gcm", secretKey(), Buffer.from(ivPart, "base64url"));
    decipher.setAuthTag(Buffer.from(tagPart, "base64url"));
    const plain = Buffer.concat([
      decipher.update(Buffer.from(dataPart, "base64url")),
      decipher.final(),
    ]);
    return plain.toString("utf8");
  } catch {
    return null;
  }
}

export function signDownloadToken(assetId: string, userId: string, exp: number): string {
  const body = `${assetId}.${userId}.${exp}`;
  const sig = createHash("sha256").update(`${body}.${secretKey().toString("hex")}`).digest("base64url");
  return `${exp}.${sig}`;
}

export function verifyDownloadToken(
  token: string | null,
  assetId: string,
  userId: string
): boolean {
  if (!token) return false;
  const [expRaw, sig] = token.split(".");
  const exp = Number(expRaw);
  if (!exp || !sig || exp < Math.floor(Date.now() / 1000)) return false;
  const expected = signDownloadToken(assetId, userId, exp).split(".")[1];
  return expected === sig;
}
