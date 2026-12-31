"use client";

import { useState } from "react";
import { COMPANY_EMAIL, COMPANY_PHONE_DISPLAY } from "@/lib/company";
import { formatCad } from "@/lib/portal/format";

export default function PayInvoiceButton({
  invoiceId,
  checkoutUrl,
  label = "Pay invoice",
  amount,
  invoices,
}: {
  invoiceId: string;
  checkoutUrl: string | null;
  label?: string;
  amount?: number;
  invoices?: Array<{ id: string; invoiceNumber: string; balance: number; checkoutUrl: string | null }>;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [method, setMethod] = useState<"card" | "interac" | "bank">("card");
  const selected = invoices?.find((item) => item.id === invoiceId) || { id: invoiceId, invoiceNumber: "", balance: amount || 0, checkoutUrl };

  async function pay(target = selected) {
    setError("");
    if (method !== "card") {
      setBusy(true);
      const res = await fetch("/api/portal/support", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subject: `Payment instructions for ${target.invoiceNumber || "invoice"}`,
          message: `Please send ${method === "interac" ? "Interac e-Transfer" : "bank transfer"} instructions for invoice ${target.invoiceNumber || target.id}.`,
        }),
      });
      const data = await res.json().catch(() => ({}));
      setBusy(false);
      if (!res.ok) {
        setError(data.error || "The payment request could not be sent.");
        return;
      }
      window.location.href = "/portal/support";
      return;
    }
    if (target.checkoutUrl) {
      window.location.href = target.checkoutUrl;
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/portal/invoices/${target.id}/pay`, { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.checkoutUrl) {
        setError(
          typeof data.error === "string" && data.error.trim()
            ? data.error
            : `Payment could not be started. Contact ${COMPANY_EMAIL} or ${COMPANY_PHONE_DISPLAY}.`
        );
        return;
      }
      window.location.href = data.checkoutUrl;
    } catch {
      setError(`Payment could not be started. Contact ${COMPANY_EMAIL} or ${COMPANY_PHONE_DISPLAY}.`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <button type="button" className="portal-btn portal-btn-primary" onClick={() => setOpen(true)} disabled={busy}>
        {label}
      </button>
      {open ? (
        <div className="portal-dialog-backdrop" onClick={() => setOpen(false)}>
          <div className="portal-dialog" onClick={(event) => event.stopPropagation()}>
            <h2>{invoices && invoices.length > 1 ? "Pay open invoices" : "Pay this invoice"}</h2>
            <p className="portal-muted">
              {amount != null ? `${formatCad(amount)} due.` : "Choose how you want to pay."} Card details are collected on the secure payment page.
            </p>
            {invoices && invoices.length > 1 ? (
              <div style={{ marginTop: 12 }}>
                {invoices.map((invoice) => (
                  <div key={invoice.id} className="portal-need">
                    <div className="copy">
                      <strong>{invoice.invoiceNumber}</strong>
                      <span>{formatCad(invoice.balance)}</span>
                    </div>
                    <button type="button" className="portal-btn portal-btn-secondary" onClick={() => void pay(invoice)}>Pay</button>
                  </div>
                ))}
                <div className="portal-need">
                  <div className="copy"><strong>Total, CAD</strong></div>
                  <strong>{formatCad(amount || invoices.reduce((sum, item) => sum + item.balance, 0))}</strong>
                </div>
              </div>
            ) : null}
            <label className="portal-need" style={{ cursor: "pointer" }}>
              <input type="radio" checked={method === "card"} onChange={() => setMethod("card")} />
              <div className="copy"><strong>Card</strong><span>Paid straight away on the secure checkout page</span></div>
            </label>
            <label className="portal-need" style={{ cursor: "pointer" }}>
              <input type="radio" checked={method === "interac"} onChange={() => setMethod("interac")} />
              <div className="copy"><strong>Interac e-Transfer</strong><span>VynTech will send instructions</span></div>
            </label>
            <label className="portal-need" style={{ cursor: "pointer" }}>
              <input type="radio" checked={method === "bank"} onChange={() => setMethod("bank")} />
              <div className="copy"><strong>Bank transfer</strong><span>Usually 2 to 3 working days after instructions</span></div>
            </label>
            {error ? <p style={{ color: "#b42318", fontSize: 13, marginTop: 8 }}>{error}</p> : null}
            <div className="portal-actions" style={{ marginTop: 16, justifyContent: "flex-end" }}>
              <button type="button" className="portal-btn portal-btn-secondary" onClick={() => setOpen(false)}>Cancel</button>
              <button type="button" className="portal-btn portal-btn-primary" disabled={busy} onClick={() => void pay()}>
                {busy ? "Opening..." : amount != null ? `Pay ${formatCad(amount)}` : "Continue"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
