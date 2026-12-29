"use client";

import { FormEvent, Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import PortalAuthFrame from "@/components/portal/PortalAuthFrame";

const fieldClass =
  "mt-1 w-full rounded-md border border-slate-300 px-3 py-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0055FF]";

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
        <label className="block text-sm font-medium">
          Your name
          <input className={fieldClass} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="mt-4 block text-sm font-medium">
          Password
          <input className={fieldClass} type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={10} />
        </label>
        <p className="mt-2 text-xs text-slate-500">Use at least 10 characters.</p>
        {error ? <p className="mt-3 text-sm text-red-700">{error}</p> : null}
        <button type="submit" className="mt-5 w-full rounded-md bg-[#0055FF] px-4 py-2.5 text-sm font-medium text-white">
          Open portal
        </button>
      </form>
    </PortalAuthFrame>
  );
}

export default function PortalInvitePage() {
  return (
    <Suspense fallback={<main className="p-8 text-sm">Loading invitation...</main>}>
      <InviteForm />
    </Suspense>
  );
}
