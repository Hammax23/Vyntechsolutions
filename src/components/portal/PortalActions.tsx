"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

export function SupportForm({ propertyId }: { propertyId: string | null }) {
  const router = useRouter();
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    const res = await fetch("/api/portal/support", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subject, message, propertyId }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error || "Request could not be sent.");
      return;
    }
    setSubject("");
    setMessage("");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <label className="block text-sm font-medium">
        Subject
        <input className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2" value={subject} onChange={(e) => setSubject(e.target.value)} required />
      </label>
      <label className="block text-sm font-medium">
        Message
        <textarea className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2" rows={4} value={message} onChange={(e) => setMessage(e.target.value)} required />
      </label>
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      <button className="rounded-md bg-[#0055FF] px-4 py-2 text-sm font-medium text-white" type="submit">
        Send request
      </button>
    </form>
  );
}

export function FileUploadForm({ propertyId }: { propertyId: string }) {
  const router = useRouter();
  const [error, setError] = useState("");

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const form = new FormData(event.currentTarget);
    form.set("propertyId", propertyId);
    const res = await fetch("/api/portal/uploads", { method: "POST", body: form });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error || "Upload failed.");
      return;
    }
    event.currentTarget.reset();
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <label className="block text-sm font-medium">
        Upload your file
        <input className="mt-1 block w-full text-sm" type="file" name="file" required />
      </label>
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      <button className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium" type="submit">
        Upload
      </button>
    </form>
  );
}

export function DownloadButton({ assetId, needsCode }: { assetId: string; needsCode: boolean }) {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function requestCode() {
    setError("");
    const res = await fetch("/api/portal/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "request_mfa" }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) setError(data.error || "Security code could not be sent.");
  }

  async function download() {
    setBusy(true);
    setError("");
    const res = await fetch(`/api/portal/downloads/${assetId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setError(data.error || "Download is not available.");
      return;
    }
    window.location.href = data.url;
  }

  return (
    <div className="mt-2 space-y-2">
      {needsCode ? (
        <div className="flex flex-wrap items-end gap-2">
          <button type="button" onClick={() => void requestCode()} className="rounded-md border border-slate-300 px-3 py-2 text-sm">
            Email security code
          </button>
          <label className="text-sm">
            Code
            <input className="ml-2 rounded-md border border-slate-300 px-2 py-1.5" value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" />
          </label>
        </div>
      ) : null}
      <button type="button" disabled={busy} onClick={() => void download()} className="rounded-md bg-[#0055FF] px-3 py-2 text-sm font-medium text-white">
        Download
      </button>
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
    </div>
  );
}

export function TransferForm({
  propertyId,
  canDomain,
  transferId,
  transferStatus,
  domainReleased,
}: {
  propertyId: string;
  canDomain: boolean;
  transferId: string | null;
  transferStatus: string | null;
  domainReleased: boolean;
}) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [note, setNote] = useState("");
  const [moveHosting, setMoveHosting] = useState(true);
  const [moveDomain, setMoveDomain] = useState(false);
  const [moveEmail, setMoveEmail] = useState(false);
  const [moveMaintenance, setMoveMaintenance] = useState(false);
  const [domainCode, setDomainCode] = useState("");
  const [error, setError] = useState("");

  async function requestCode() {
    setError("");
    const res = await fetch("/api/portal/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "request_mfa" }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) setError(data.error || "Security code could not be sent.");
  }

  async function start(event: FormEvent) {
    event.preventDefault();
    setError("");
    const res = await fetch("/api/portal/transfer", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "start",
        propertyId,
        code,
        note,
        moveHosting,
        moveDomain,
        moveEmail,
        moveMaintenance,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error || "Transfer could not be started.");
      return;
    }
    router.refresh();
  }

  async function reveal() {
    setError("");
    const res = await fetch("/api/portal/transfer", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "reveal_domain_code", propertyId, code }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error || "Domain authorization is not available.");
      return;
    }
    setDomainCode(data.code || "");
  }

  async function confirm() {
    if (!transferId) return;
    setError("");
    const res = await fetch("/api/portal/transfer", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "confirm", propertyId, transferId, code }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error || "Transfer could not be confirmed.");
      return;
    }
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <button type="button" onClick={() => void requestCode()} className="rounded-md border border-slate-300 px-3 py-2 text-sm">
        Email security code
      </button>
      <label className="block text-sm font-medium">
        Security code
        <input className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2" value={code} onChange={(e) => setCode(e.target.value)} />
      </label>
      {!transferId ? (
        <form onSubmit={start} className="space-y-2">
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={moveHosting} onChange={(e) => setMoveHosting(e.target.checked)} /> Move hosting</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={moveDomain} disabled={!canDomain} onChange={(e) => setMoveDomain(e.target.checked)} /> Transfer domain</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={moveEmail} onChange={(e) => setMoveEmail(e.target.checked)} /> Move email</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={moveMaintenance} onChange={(e) => setMoveMaintenance(e.target.checked)} /> End maintenance</label>
          <textarea className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm" rows={3} placeholder="Optional note for VynTech" value={note} onChange={(e) => setNote(e.target.value)} />
          <button className="rounded-md bg-[#0055FF] px-4 py-2 text-sm font-medium text-white" type="submit">Start transfer</button>
        </form>
      ) : (
        <div className="space-y-2">
          {domainReleased ? (
            <button type="button" onClick={() => void reveal()} className="rounded-md border border-slate-300 px-3 py-2 text-sm">
              Show domain authorization
            </button>
          ) : null}
          {domainCode ? <p className="rounded-md bg-slate-50 px-3 py-2 text-sm">Domain authorization: {domainCode}</p> : null}
          {transferStatus === "confirmed" ? (
            <p className="text-sm text-slate-600">You confirmed the new provider is live. VynTech will close the exited services.</p>
          ) : transferStatus === "package_ready" || transferStatus === "cutover" || transferStatus === "downloaded" ? (
            <button type="button" onClick={() => void confirm()} className="rounded-md bg-[#0055FF] px-4 py-2 text-sm font-medium text-white">
              Confirm new provider is live
            </button>
          ) : (
            <p className="text-sm text-slate-600">You can confirm after VynTech marks the handover package ready.</p>
          )}
        </div>
      )}
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
    </div>
  );
}

export function DisableUserButton({ userId }: { userId: string }) {
  const router = useRouter();
  const [error, setError] = useState("");

  async function disable() {
    setError("");
    const res = await fetch("/api/portal/account", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "disable_user", userId }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error || "User could not be removed.");
      return;
    }
    router.refresh();
  }

  return (
    <div className="mt-2">
      <button type="button" onClick={() => void disable()} className="rounded-md border border-slate-300 px-3 py-1.5 text-sm">
        Remove access
      </button>
      {error ? <p className="mt-1 text-sm text-red-700">{error}</p> : null}
    </div>
  );
}

export function InviteUserForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("viewer");
  const [message, setMessage] = useState("");

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const res = await fetch("/api/portal/account", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, email, role }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMessage(data.error || "Invite failed.");
      return;
    }
    setMessage(data.emailed ? "Invitation sent." : `Invitation created. Share this link: ${data.inviteUrl}`);
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <input className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm" placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} required />
      <input className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm" placeholder="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
      <select className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm" value={role} onChange={(e) => setRole(e.target.value)}>
        <option value="billing">Billing</option>
        <option value="technical">Technical</option>
        <option value="viewer">Viewer</option>
      </select>
      <button className="rounded-md bg-[#0055FF] px-4 py-2 text-sm font-medium text-white" type="submit">Invite user</button>
      {message ? <p className="text-sm text-slate-700">{message}</p> : null}
    </form>
  );
}
