"use client";

import { useRouter } from "next/navigation";

export function PortalLogoutButton() {
  const router = useRouter();
  async function logout() {
    await fetch("/api/portal/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "logout" }),
    });
    router.push("/portal/login");
    router.refresh();
  }
  return (
    <button type="button" className="portal-btn portal-btn-ghost" onClick={() => void logout()}>
      Sign out
    </button>
  );
}
