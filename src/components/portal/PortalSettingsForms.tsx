"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import type { PortalEmailPrefs } from "@/lib/portal/prefs";

function Toggle({ on, onClick, label }: { on: boolean; onClick: () => void; label: string }) {
  return (
    <button type="button" className={`portal-toggle${on ? " is-on" : ""}`} aria-pressed={on} aria-label={label} onClick={onClick}>
      <span />
    </button>
  );
}

export function EmailPrefToggles({ initial }: { initial: PortalEmailPrefs }) {
  const router = useRouter();
  const [prefs, setPrefs] = useState(initial);
  const rows: Array<{ key: keyof PortalEmailPrefs; title: string; detail: string }> = [
    { key: "approval", title: "Something needs my approval", detail: "Straight away" },
    { key: "invoice", title: "An invoice is sent or due", detail: "On the day and 3 days before" },
    { key: "milestone", title: "A milestone is delivered", detail: "Straight away" },
    { key: "siteDown", title: "A site goes down", detail: "Straight away" },
    { key: "weekly", title: "The weekly summary is ready", detail: "Mondays at 9:00" },
  ];

  async function save(next: PortalEmailPrefs) {
    setPrefs(next);
    await fetch("/api/portal/account", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "save_prefs", prefs: next }),
    });
    router.refresh();
  }

  return (
    <>
      {rows.map((row) => (
        <div key={row.key} className="portal-need">
          <div className="copy"><strong>{row.title}</strong><span>{row.detail}</span></div>
          <Toggle on={prefs[row.key]} label={row.title} onClick={() => void save({ ...prefs, [row.key]: !prefs[row.key] })} />
        </div>
      ))}
    </>
  );
}

export function AppearanceToggle({ initial }: { initial: "light" | "dark" }) {
  const router = useRouter();
  const [appearance, setAppearance] = useState(initial);
  async function toggle() {
    const next = appearance === "dark" ? "light" : "dark";
    setAppearance(next);
    await fetch("/api/portal/account", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "save_prefs", appearance: next }),
    });
    router.refresh();
  }
  return (
    <div className="portal-need">
      <div className="copy"><strong>Dark appearance</strong><span>Use the dark Client Portal theme</span></div>
      <Toggle on={appearance === "dark"} label="Dark appearance" onClick={() => void toggle()} />
    </div>
  );
}

export function SecurityPanel({
  totpEnabled,
  twoStepEmail,
  requireTwoStep,
  canRequire,
  passwordChangedAt,
}: {
  totpEnabled: boolean;
  twoStepEmail: boolean;
  requireTwoStep: boolean;
  canRequire: boolean;
  passwordChangedAt: string;
}) {
  const router = useRouter();
  const [qr, setQr] = useState("");
  const [secret, setSecret] = useState("");
  const [code, setCode] = useState("");
  const [backups, setBackups] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [changing, setChanging] = useState(false);

  async function post(body: Record<string, unknown>) {
    setError("");
    const res = await fetch("/api/portal/account", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error || "That security change could not be saved.");
      return null;
    }
    router.refresh();
    return data;
  }

  return (
    <>
      <div className="portal-need">
        <div className="copy"><strong>Two-step sign in</strong><span>{totpEnabled ? "Authenticator app is on" : twoStepEmail ? "Email code is on" : "A code from your authenticator app or email"}</span></div>
        <button
          type="button"
          className={`portal-toggle${totpEnabled || twoStepEmail ? " is-on" : ""}`}
          aria-label="Two-step sign in"
          onClick={() => void (totpEnabled || twoStepEmail ? post({ action: "disable_totp" }) : post({ action: "start_totp" }).then((data) => {
            if (data?.qr) {
              setQr(data.qr);
              setSecret(data.secret);
            }
          }))}
        >
          <span />
        </button>
      </div>
      {qr ? (
        <div style={{ marginTop: 12 }}>
          <img src={qr} alt="Authenticator QR code" width={160} height={160} />
          <p className="portal-muted">Or enter this key: {secret}</p>
          <label className="portal-field">Code<input value={code} onChange={(event) => setCode(event.target.value)} /></label>
          <button type="button" className="portal-btn portal-btn-primary" style={{ marginTop: 8 }} onClick={() => void post({ action: "enable_totp", code }).then((data) => {
            if (data?.backups) setBackups(data.backups);
            setQr("");
          })}>Confirm authenticator</button>
          <button type="button" className="portal-btn portal-btn-secondary" style={{ marginTop: 8, marginLeft: 8 }} onClick={() => void post({ action: "enable_email_two_step" })}>Use email codes instead</button>
        </div>
      ) : null}
      {backups.length > 0 ? <p className="portal-muted">Save these backup codes: {backups.join(", ")}</p> : null}
      <div className="portal-need">
        <div className="copy"><strong>Require it for everyone</strong><span>People without it are asked to set it up</span></div>
        {canRequire ? (
          <Toggle on={requireTwoStep} label="Require two-step" onClick={() => void post({ action: "require_two_step", enabled: !requireTwoStep })} />
        ) : <span className="portal-muted">{requireTwoStep ? "Required" : "Optional"}</span>}
      </div>
      <div className="portal-need">
        <div className="copy"><strong>Password</strong><span>Last changed {passwordChangedAt}</span></div>
        <button type="button" className="portal-btn portal-btn-secondary" onClick={() => setChanging((value) => !value)}>Change</button>
      </div>
      {changing ? (
        <form
          onSubmit={(event: FormEvent) => {
            event.preventDefault();
            void post({ action: "change_password", current, next }).then((data) => {
              if (data) {
                setChanging(false);
                setCurrent("");
                setNext("");
              }
            });
          }}
        >
          <label className="portal-field">Current password<input type="password" value={current} onChange={(event) => setCurrent(event.target.value)} required /></label>
          <label className="portal-field" style={{ marginTop: 8 }}>New password<input type="password" value={next} onChange={(event) => setNext(event.target.value)} required minLength={10} /></label>
          <button type="submit" className="portal-btn portal-btn-primary" style={{ marginTop: 8 }}>Save password</button>
        </form>
      ) : null}
      <div className="portal-need">
        <div className="copy"><strong>Download our data</strong><span>Projects, files and invoices in one archive</span></div>
        <a className="portal-btn portal-btn-secondary" href="/api/portal/account/export">Request</a>
      </div>
      {error ? <p style={{ color: "#b42318", fontSize: 13 }}>{error}</p> : null}
    </>
  );
}

export function CompanyDetailsForm({
  name,
  billingEmail,
  billingPhone,
  billingAddress,
  canEdit,
}: {
  name: string;
  billingEmail: string;
  billingPhone: string;
  billingAddress: string;
  canEdit: boolean;
}) {
  const router = useRouter();
  const [company, setCompany] = useState(name);
  const [email, setEmail] = useState(billingEmail);
  const [phone, setPhone] = useState(billingPhone);
  const [address, setAddress] = useState(billingAddress);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setSaved("");
    const res = await fetch("/api/portal/account", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "save_company", name: company, billingEmail: email, billingPhone: phone, billingAddress: address }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error || "Company details could not be saved.");
      return;
    }
    setSaved("Company details saved.");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit}>
      <div className="portal-grid-equal">
        <label className="portal-field">Company name<input value={company} onChange={(event) => setCompany(event.target.value)} readOnly={!canEdit} /></label>
        <label className="portal-field">Send invoices to<input value={email} onChange={(event) => setEmail(event.target.value)} readOnly={!canEdit} /></label>
        <label className="portal-field">Phone<input value={phone} onChange={(event) => setPhone(event.target.value)} readOnly={!canEdit} /></label>
        <label className="portal-field">Billing address<input value={address} onChange={(event) => setAddress(event.target.value)} readOnly={!canEdit} /></label>
      </div>
      {error ? <p style={{ color: "#b42318", fontSize: 13, marginTop: 8 }}>{error}</p> : null}
      {saved ? <p className="portal-muted" style={{ marginTop: 8 }}>{saved}</p> : null}
      {canEdit ? <div style={{ marginTop: 16, textAlign: "right" }}><button className="portal-btn portal-btn-primary" type="submit">Save details</button></div> : null}
    </form>
  );
}

export function EditUserButton({ userId, name, role }: { userId: string; name: string; role: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [nextName, setNextName] = useState(name);
  const [nextRole, setNextRole] = useState(role);
  const [error, setError] = useState("");

  async function save() {
    const res = await fetch("/api/portal/account", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "edit_user", userId, name: nextName, role: nextRole }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error || "User could not be updated.");
      return;
    }
    setOpen(false);
    router.refresh();
  }

  return (
    <>
      <button type="button" className="portal-btn portal-btn-ghost" onClick={() => setOpen(true)}>Edit</button>
      {open ? (
        <div className="portal-dialog-backdrop" onClick={() => setOpen(false)}>
          <div className="portal-dialog" onClick={(event) => event.stopPropagation()}>
            <h2>Edit user</h2>
            <label className="portal-field">Name<input value={nextName} onChange={(event) => setNextName(event.target.value)} /></label>
            <label className="portal-field" style={{ marginTop: 8 }}>
              Role
              <select value={nextRole} onChange={(event) => setNextRole(event.target.value)}>
                <option value="billing">Billing</option>
                <option value="technical">Technical</option>
                <option value="viewer">Viewer</option>
              </select>
            </label>
            {error ? <p style={{ color: "#b42318", fontSize: 13 }}>{error}</p> : null}
            <div className="portal-actions" style={{ marginTop: 16, justifyContent: "flex-end" }}>
              <button type="button" className="portal-btn portal-btn-secondary" onClick={() => setOpen(false)}>Cancel</button>
              <button type="button" className="portal-btn portal-btn-primary" onClick={() => void save()}>Save</button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
