"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

export function SupportForm({
  propertyId,
  defaultSubject = "",
  defaultMessage = "",
}: {
  propertyId: string | null;
  defaultSubject?: string;
  defaultMessage?: string;
}) {
  const router = useRouter();
  const [subject, setSubject] = useState(defaultSubject);
  const [message, setMessage] = useState(defaultMessage);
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
      <label className="portal-field">
        Subject
        <input className="portal-input" style={{ width: "100%", marginTop: 6 }} value={subject} onChange={(e) => setSubject(e.target.value)} required />
      </label>
      <label className="portal-field">
        Message
        <textarea rows={4} value={message} onChange={(e) => setMessage(e.target.value)} required />
      </label>
      {error ? <p style={{ color: "#b42318", fontSize: 13 }}>{error}</p> : null}
      <button className="portal-btn portal-btn-primary" type="submit">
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
      <button className="portal-btn portal-btn-secondary" type="submit">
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
      <button type="button" disabled={busy} onClick={() => void download()} className="portal-btn portal-btn-ghost">
        Download
      </button>
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
    </div>
  );
}

export function DisableUserButton({ userId }: { userId: string }) {
  const router = useRouter();
  const [error, setError] = useState("");

  async function disable() {
    if (!window.confirm("Remove this person's portal access? A pending invitation will be cancelled.")) return;
    setError("");
    try {
      const res = await fetch("/api/portal/account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "disable_user", userId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Access could not be removed.");
        return;
      }
      router.refresh();
    } catch {
      setError("Access could not be removed. Check your connection and try again.");
    }
  }

  return (
    <div className="mt-2">
      <button type="button" onClick={() => void disable()} className="rounded-md border border-red-200 px-3 py-1.5 text-sm text-red-700">
        Remove access
      </button>
      {error ? <p className="mt-1 text-sm text-red-700">{error}</p> : null}
    </div>
  );
}

export function RestoreUserButton({ userId }: { userId: string }) {
  const router = useRouter();
  const [error, setError] = useState("");

  async function restore() {
    setError("");
    try {
      const res = await fetch("/api/portal/account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "restore_user", userId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Access could not be restored.");
        return;
      }
      router.refresh();
    } catch {
      setError("Access could not be restored. Check your connection and try again.");
    }
  }

  return (
    <div className="mt-2">
      <button type="button" onClick={() => void restore()} className="rounded-md border border-slate-300 px-3 py-1.5 text-sm">
        Restore access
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
  const [error, setError] = useState("");

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setMessage("");
    try {
      const res = await fetch("/api/portal/account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, role }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Invite failed.");
        return;
      }
      setMessage(data.emailed ? "Invitation sent." : `Invitation created. Share this link: ${data.inviteUrl}`);
      router.refresh();
    } catch {
      setError("Invite failed. Check your connection and try again.");
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <input className="portal-input" style={{ width: "100%" }} placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} required />
      <input className="portal-input" style={{ width: "100%" }} placeholder="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
      <select className="portal-input" style={{ width: "100%" }} value={role} onChange={(e) => setRole(e.target.value)}>
        <option value="billing">Billing</option>
        <option value="technical">Technical</option>
        <option value="viewer">Viewer</option>
      </select>
      <button className="portal-btn portal-btn-primary" type="submit">Invite someone</button>
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      {message ? <p className="text-sm text-slate-700">{message}</p> : null}
    </form>
  );
}
