"use client";

import { FormEvent, Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import PortalAuthFrame from "@/components/portal/PortalAuthFrame";

const fieldClass =
  "mt-1 w-full rounded-md border border-slate-300 px-3 py-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0055FF]";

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
        <label className="block text-sm font-medium">
          New password
          <input className={fieldClass} type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={10} />
        </label>
        {error ? <p className="mt-3 text-sm text-red-700">{error}</p> : null}
        <button type="submit" className="mt-5 w-full rounded-md bg-[#0055FF] px-4 py-2.5 text-sm font-medium text-white">
          Save password
        </button>
      </form>
    </PortalAuthFrame>
  );
}

export default function PortalResetPage() {
  return (
    <Suspense fallback={<main className="p-8 text-sm">Loading...</main>}>
      <ResetForm />
    </Suspense>
  );
}
