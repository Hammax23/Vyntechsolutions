"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

export default function SupportThread({
  requestId,
  closed,
  canReply,
}: {
  requestId: string;
  closed: boolean;
  canReply: boolean;
}) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function send(action: "reply" | "close") {
    setBusy(true);
    setError("");
    const res = await fetch("/api/portal/support", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, id: requestId, message }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setError(data.error || "The request could not be updated.");
      return;
    }
    setMessage("");
    router.refresh();
  }

  if (closed || !canReply) return null;

  return (
    <form
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        void send("reply");
      }}
      style={{ marginTop: 16 }}
    >
      <label className="portal-field">
        Write a reply
        <textarea rows={4} value={message} onChange={(event) => setMessage(event.target.value)} required minLength={2} />
      </label>
      {error ? <p style={{ color: "#b42318", fontSize: 13 }}>{error}</p> : null}
      <div className="portal-actions" style={{ marginTop: 12, justifyContent: "flex-end" }}>
        <button type="button" className="portal-btn portal-btn-secondary" disabled={busy} onClick={() => void send("close")}>Close request</button>
        <button type="submit" className="portal-btn portal-btn-primary" disabled={busy}>Send</button>
      </div>
    </form>
  );
}
