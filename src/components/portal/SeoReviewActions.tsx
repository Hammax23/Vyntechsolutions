"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function SeoReviewActions({ reviewId }: { reviewId: string }) {
  const router = useRouter();
  const [comment, setComment] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function decide(decision: "approved" | "changes_requested") {
    setBusy(true);
    setError("");
    const res = await fetch("/api/portal/seo", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reviewId, decision, comment }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setError(data.error || "Decision could not be saved.");
      return;
    }
    router.refresh();
  }

  return (
    <div className="space-y-2">
      <textarea
        className="portal-input"
        style={{ width: "100%", height: "auto", padding: 10 }}
        rows={2}
        placeholder="Optional note, required if you request changes"
        value={comment}
        onChange={(e) => setComment(e.target.value)}
      />
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy} className="portal-btn portal-btn-primary" onClick={() => void decide("approved")}>
          Approve
        </button>
        <button type="button" disabled={busy} className="portal-btn portal-btn-secondary" onClick={() => void decide("changes_requested")}>
          Request changes
        </button>
      </div>
    </div>
  );
}
