"use client";

import { FormEvent, Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import PortalAuthFrame from "@/components/portal/PortalAuthFrame";

const fieldClass =
  "mt-1 w-full rounded-md border border-slate-300 px-3 py-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0055FF]";

function PortalLoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (params.get("expired") !== "1") return;
    void fetch("/api/portal/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "logout" }),
    });
  }, [params]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const res = await fetch("/api/portal/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "login", email, password }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setError(data.error || "Sign in failed.");
      return;
    }
    router.push("/portal");
    router.refresh();
  }

  async function requestReset() {
    setNotice("");
    setError("");
    await fetch("/api/portal/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "request_reset", email }),
    });
    setNotice("If that email has a portal account, a reset link has been sent.");
  }

  return (
    <PortalAuthFrame
      title="Client portal"
      intro="Sign in to view your projects, billing, and ownership records."
    >
      <form onSubmit={onSubmit}>
        <label className="block text-sm font-medium text-slate-700">
          Email
          <input
            className={fieldClass}
            type="email"
            autoComplete="username"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </label>
        <label className="mt-4 block text-sm font-medium text-slate-700">
          Password
          <input
            className={fieldClass}
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
        </label>
        {error ? <p className="mt-3 text-sm text-red-700">{error}</p> : null}
        {notice ? <p className="mt-3 text-sm text-slate-700">{notice}</p> : null}
        <button
          type="submit"
          disabled={busy}
          className="mt-5 w-full rounded-md bg-[#0055FF] px-4 py-2.5 text-sm font-medium text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0055FF] disabled:opacity-60"
        >
          {busy ? "Signing in..." : "Sign in"}
        </button>
        <button type="button" onClick={() => void requestReset()} className="mt-3 text-sm text-[#0055FF]">
          Reset password
        </button>
      </form>
    </PortalAuthFrame>
  );
}

export default function PortalLoginPage() {
  return (
    <Suspense fallback={<main className="p-8 text-sm text-slate-600">Loading sign in...</main>}>
      <PortalLoginForm />
    </Suspense>
  );
}
