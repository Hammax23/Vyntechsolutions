"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

export default function PortalDialog({
  trigger,
  title,
  description,
  subject,
  propertyId,
  submitLabel = "Send",
}: {
  trigger: React.ReactNode;
  title: string;
  description: string;
  subject: string;
  propertyId?: string | null;
  submitLabel?: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const res = await fetch("/api/portal/support", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subject, message, propertyId }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setError(data.error || "The request could not be sent.");
      return;
    }
    setOpen(false);
    setMessage("");
    router.push("/portal/support");
    router.refresh();
  }

  return (
    <>
      <span onClick={() => setOpen(true)}>{trigger}</span>
      {open ? (
        <div className="portal-dialog-backdrop" onClick={() => setOpen(false)}>
          <form className="portal-dialog" onClick={(event) => event.stopPropagation()} onSubmit={onSubmit}>
            <h2>{title}</h2>
            <p className="portal-muted">{description}</p>
            <label className="portal-field" style={{ marginTop: 16 }}>
              Details
              <textarea rows={4} value={message} onChange={(event) => setMessage(event.target.value)} required minLength={8} />
            </label>
            {error ? <p style={{ color: "#b42318", fontSize: 13 }}>{error}</p> : null}
            <div className="portal-actions" style={{ marginTop: 16, justifyContent: "flex-end" }}>
              <button type="button" className="portal-btn portal-btn-secondary" onClick={() => setOpen(false)}>Cancel</button>
              <button type="submit" className="portal-btn portal-btn-primary" disabled={busy}>{busy ? "Sending..." : submitLabel}</button>
            </div>
          </form>
        </div>
      ) : null}
    </>
  );
}
