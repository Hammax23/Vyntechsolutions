"use client";

import { FormEvent, Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import PortalAuthFrame from "@/components/portal/PortalAuthFrame";

function ResetForm() {
  const params = useSearchParams();
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const token = params.get("token") || "";

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const res = await fetch("/api/portal/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "reset", token, password }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error || "Password could not be reset.");
      return;
    }
    router.push("/portal/login");
  }

  return (
    <PortalAuthFrame title="Reset password" intro="Choose a new password for your client portal.">
      <form onSubmit={onSubmit}>
        <label className="portal-field">
          New password
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={10} />
        </label>
        {error ? <p style={{ marginTop: 12, color: "#b42318", fontSize: 13 }}>{error}</p> : null}
        <button type="submit" className="portal-btn portal-btn-primary" style={{ width: "100%", marginTop: 16, height: 40 }}>
          Save password
        </button>
      </form>
    </PortalAuthFrame>
  );
}

export default function PortalResetPage() {
  return (
    <Suspense fallback={<main className="portal-root" style={{ padding: 32 }}>Loading...</main>}>
      <ResetForm />
    </Suspense>
  );
}
