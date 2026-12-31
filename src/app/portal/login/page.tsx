"use client";

import { FormEvent, Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Mail } from "lucide-react";
import PortalAuthFrame from "@/components/portal/PortalAuthFrame";

function PortalLoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [twoStep, setTwoStep] = useState<"totp" | "email" | null>(null);
  const [code, setCode] = useState("");
  const [backup, setBackup] = useState("");
  const [useBackup, setUseBackup] = useState(false);

  useEffect(() => {
    const expired = params.get("expired") === "1";
    const disabled = params.get("disabled") === "1";
    const closed = params.get("closed") === "1";
    const magic = params.get("magic");
    if (magic) {
      void consumeMagic(magic);
      return;
    }
    if (!expired && !disabled && !closed) return;
    if (disabled) setError("This login has been disabled. Contact VynTech Solutions.");
    else if (closed) setError("This client account is closed. Contact VynTech Solutions.");
    else setError("Your session ended. Sign in again.");
    void fetch("/api/portal/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "logout" }),
    });
  }, [params]);

  async function consumeMagic(token: string) {
    setBusy(true);
    const res = await fetch("/api/portal/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "consume_magic", token }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setError(data.error || "This sign-in link is invalid or expired.");
      return;
    }
    if (data.needsTwoStep) {
      setTwoStep(data.method === "totp" ? "totp" : "email");
      return;
    }
    router.push("/portal");
    router.refresh();
  }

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
    if (data.needsTwoStep) {
      setTwoStep(data.method === "totp" ? "totp" : "email");
      return;
    }
    router.push("/portal");
    router.refresh();
  }

  async function verifyCode(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    if (!useBackup && code.length !== 6) {
      setBusy(false);
      setError("Enter the 6-digit code.");
      return;
    }
    const res = await fetch("/api/portal/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "verify_two_step", code, backup: useBackup ? backup : "" }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setError(data.error || "That code is incorrect or expired.");
      return;
    }
    router.push("/portal");
    router.refresh();
  }

  async function requestReset() {
    setNotice("");
    setError("");
    try {
      const res = await fetch("/api/portal/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "request_reset", email }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "The reset email could not be sent.");
        return;
      }
      setNotice("If that email has a portal account, a reset link has been sent.");
    } catch {
      setError("The reset email could not be sent. Check your connection and try again.");
    }
  }

  async function requestMagic() {
    setNotice("");
    setError("");
    if (!email) {
      setError("Enter your email address first.");
      return;
    }
    try {
      const res = await fetch("/api/portal/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "request_magic", email }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "The sign-in link could not be sent.");
        return;
      }
      setNotice("If that email has a portal account, a sign-in link has been sent.");
    } catch {
      setError("The sign-in link could not be sent. Check your connection and try again.");
    }
  }

  if (twoStep) {
    return (
      <PortalAuthFrame
        title="Enter your code"
        intro={twoStep === "totp" ? "Open your authenticator app and type the 6 digits it shows for VynTech." : "Enter the 6-digit code we emailed you."}
      >
        <form onSubmit={verifyCode}>
          {useBackup ? (
            <label className="portal-field">
              Backup code
              <input value={backup} onChange={(event) => setBackup(event.target.value)} required />
            </label>
          ) : (
            <div className="portal-otp" role="group" aria-label="Six-digit code">
              {Array.from({ length: 6 }).map((_, index) => (
                <input
                  key={index}
                  value={code[index] || ""}
                  inputMode="numeric"
                  maxLength={1}
                  aria-label={`Digit ${index + 1}`}
                  onChange={(event) => {
                    const digit = event.target.value.replace(/\D/g, "").slice(-1);
                    const next = `${code.slice(0, index)}${digit}${code.slice(index + 1)}`.slice(0, 6);
                    setCode(next);
                    const sibling = event.currentTarget.nextElementSibling as HTMLInputElement | null;
                    if (digit && sibling) sibling.focus();
                  }}
                />
              ))}
            </div>
          )}
          {error ? <p style={{ marginTop: 12, color: "#b42318", fontSize: 13 }}>{error}</p> : null}
          <button type="submit" disabled={busy} className="portal-btn portal-btn-primary" style={{ width: "100%", marginTop: 16, height: 40 }}>
            {busy ? "Checking..." : "Continue"}
          </button>
          <button type="button" className="portal-btn portal-btn-secondary" style={{ width: "100%", marginTop: 8, height: 40 }} onClick={() => setUseBackup((value) => !value)}>
            {useBackup ? "Use a 6-digit code" : "Use a backup code"}
          </button>
          <button
            type="button"
            className="portal-btn portal-btn-ghost"
            style={{ marginTop: 14 }}
            onClick={() => {
              setTwoStep(null);
              setCode("");
              setBackup("");
            }}
          >
            I lost my phone
          </button>
          <p className="portal-muted" style={{ marginTop: 12 }}>Use a backup code, or ask VynTech to reset two-step sign in after you verify the account.</p>
        </form>
      </PortalAuthFrame>
    );
  }

  return (
    <PortalAuthFrame title="Sign in" intro="Use the email address your invitation was sent to.">
      <form onSubmit={onSubmit}>
        <label className="portal-field">
          Email
          <input type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required />
        </label>
        <label className="portal-field" style={{ marginTop: 14 }}>
          Password
          <input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
        </label>
        {error ? <p style={{ marginTop: 12, color: "#b42318", fontSize: 13 }}>{error}</p> : null}
        {notice ? <p className="portal-muted" style={{ marginTop: 12 }}>{notice}</p> : null}
        <button type="button" onClick={() => void requestReset()} className="portal-btn portal-btn-ghost" style={{ marginTop: 14 }}>
          Forgot your password?
        </button>
        <button type="submit" disabled={busy} className="portal-btn portal-btn-primary" style={{ width: "100%", marginTop: 16, height: 40 }}>
          {busy ? "Signing in..." : "Sign in"}
        </button>
        <button type="button" onClick={() => void requestMagic()} className="portal-btn portal-btn-secondary" style={{ width: "100%", marginTop: 8, height: 40 }}>
          <Mail size={16} />
          Email me a sign-in link
        </button>
        <p className="portal-muted" style={{ marginTop: 16 }}>
          No account yet? Your project manager sends the invitation when your first project starts.
        </p>
      </form>
    </PortalAuthFrame>
  );
}

export default function PortalLoginPage() {
  return (
    <Suspense fallback={<main className="portal-root" style={{ padding: 32 }}>Loading sign in...</main>}>
      <PortalLoginForm />
    </Suspense>
  );
}
