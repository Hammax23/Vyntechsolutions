"use client";

import { FormEvent, Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import PortalAuthFrame from "@/components/portal/PortalAuthFrame";

function InviteForm() {
  const params = useSearchParams();
  const router = useRouter();
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const token = params.get("token") || "";

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    const res = await fetch("/api/portal/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "accept_invite", token, password, name }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error || "Invitation could not be accepted.");
      return;
    }
    router.push("/portal");
    router.refresh();
  }

  return (
    <PortalAuthFrame title="Accept invitation" intro="Create your password to open the client portal.">
      <form onSubmit={onSubmit}>
        <label className="portal-field">
          Your name
          <input value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="portal-field" style={{ marginTop: 14 }}>
          Password
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={10} />
        </label>
        <p className="portal-muted" style={{ marginTop: 8 }}>Use at least 10 characters.</p>
        {error ? <p style={{ marginTop: 12, color: "#b42318", fontSize: 13 }}>{error}</p> : null}
        <button type="submit" className="portal-btn portal-btn-primary" style={{ width: "100%", marginTop: 16, height: 40 }}>
          Open portal
        </button>
      </form>
    </PortalAuthFrame>
  );
}

export default function PortalInvitePage() {
  return (
    <Suspense fallback={<main className="portal-root" style={{ padding: 32 }}>Loading invitation...</main>}>
      <InviteForm />
    </Suspense>
  );
}
