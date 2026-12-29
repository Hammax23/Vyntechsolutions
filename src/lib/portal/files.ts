import { createHash, randomBytes } from "crypto";
import { promises as fs } from "fs";
import path from "path";

const UPLOAD_ROOT = path.join(process.cwd(), "uploads", "portal");
export const MAX_PORTAL_FILE_BYTES = 15 * 1024 * 1024;

export function portalUploadRoot(): string {
  return UPLOAD_ROOT;
}

export async function savePortalFile(opts: {
  propertyId: string;
  fileName: string;
  bytes: Buffer;
}): Promise<{ storagePath: string; checksum: string; byteSize: number }> {
  const safeName = opts.fileName.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120) || "file";
  const stored = `${Date.now()}-${randomBytes(6).toString("hex")}-${safeName}`;
  const dir = path.join(UPLOAD_ROOT, opts.propertyId);
  await fs.mkdir(dir, { recursive: true });
  const absolute = path.join(dir, stored);
  await fs.writeFile(absolute, opts.bytes);
  return {
    storagePath: path.join(opts.propertyId, stored).replace(/\\/g, "/"),
    checksum: createHash("sha256").update(opts.bytes).digest("hex"),
    byteSize: opts.bytes.byteLength,
  };
}

export function resolvePortalFile(storagePath: string): string | null {
  const absolute = path.resolve(UPLOAD_ROOT, storagePath);
  const root = path.resolve(UPLOAD_ROOT);
  if (!absolute.startsWith(root)) return null;
  return absolute;
}
