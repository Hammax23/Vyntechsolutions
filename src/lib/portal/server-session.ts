import { cookies } from "next/headers";
import { portalCookieName, verifyPortalSession, type PortalSessionPayload } from "@/lib/portal/session";

export async function readPortalSession(): Promise<PortalSessionPayload | null> {
  const token = cookies().get(portalCookieName())?.value;
  return verifyPortalSession(token);
}
