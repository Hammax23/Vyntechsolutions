"use client";

import { FormEvent, ReactNode, useEffect, useMemo, useState } from "react";
import {
  PORTAL_PLATFORM_GROUPS_BY_SERVICE,
  PORTAL_SERVICES,
  defaultPlatformForService,
  platformLabel,
  platformsForService,
  serviceLabel,
} from "@/lib/portal/format";

type Org = {
  id: string;
  name: string;
  billingEmail: string;
  status: string;
  users: { id: string; name: string; email: string; role: string; status: string }[];
  properties: {
    id: string;
    name: string;
    serviceType: string;
    platformType: string;
    status: string;
    ownershipStatus: string;
    domainName: string | null;
  }[];
};

const fieldClass =
  "mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-[#0055FF] focus:ring-2 focus:ring-[#0055FF]/15";
const labelClass = "block text-xs font-medium text-slate-600";
const cardClass = "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm";
const primaryBtn =
  "inline-flex items-center justify-center rounded-lg bg-[#0055FF] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#0046d4]";
const secondaryBtn =
  "inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50";

const INVENTORY_FIELDS: Array<[string, string]> = [
  ["productionUrl", "Production URL"],
  ["stagingUrl", "Staging URL"],
  ["domainName", "Domain"],
  ["registrar", "Registrar"],
  ["registrant", "Registrant"],
  ["nameservers", "Nameservers"],
  ["dnsHost", "DNS host"],
  ["domainManagedBy", "Domain managed by"],
  ["hostingProvider", "Hosting provider"],
  ["hostingPlan", "Hosting plan"],
  ["sslStatus", "SSL status"],
  ["emailProvider", "Email provider"],
  ["mailboxes", "Mailboxes"],
  ["emailDnsStatus", "Email DNS status"],
  ["backupSchedule", "Backup schedule"],
  ["backupRetention", "Backup retention"],
  ["lastBackupStatus", "Last backup status"],
  ["backupLocation", "Backup location"],
  ["licenses", "Licenses"],
  ["handoverNotes", "Handover contents"],
  ["projectId", "Project ID"],
];

const DATE_FIELDS: Array<[string, string]> = [
  ["domainExpiry", "Domain expiry"],
  ["domainLockUntil", "Domain lock until"],
  ["hostingRenewalAt", "Hosting renewal"],
  ["sslExpiry", "SSL expiry"],
  ["emailRenewalAt", "Email renewal"],
];

function pretty(value: string): string {
  return value.replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function PlatformOptions({ serviceType }: { serviceType: string }) {
  const groups = PORTAL_PLATFORM_GROUPS_BY_SERVICE[serviceType] || PORTAL_PLATFORM_GROUPS_BY_SERVICE["web-development"];
  return (
    <>
      {groups.map((group) => (
        <optgroup key={group.label} label={group.label}>
          {group.options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </optgroup>
      ))}
    </>
  );
}

function Badge({ children, tone = "slate" }: { children: ReactNode; tone?: "slate" | "blue" | "green" | "amber" }) {
  const tones = {
    slate: "bg-slate-100 text-slate-700",
    blue: "bg-[#0055FF]/10 text-[#0055FF]",
    green: "bg-emerald-50 text-emerald-700",
    amber: "bg-amber-50 text-amber-800",
  };
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${tones[tone]}`}>{children}</span>;
}

export default function CustomerPortalSection({ isOwner }: { isOwner: boolean }) {
  const [orgs, setOrgs] = useState<Org[]>([]);
  const [transfers, setTransfers] = useState<Array<{ id: string; status: string; moveDomain: boolean; property: { name: string }; org: { name: string } }>>([]);
  const [support, setSupport] = useState<Array<{ id: string; subject: string; status: string; org: { name: string } }>>([]);
  const [renewals, setRenewals] = useState<Array<{ id: string; name: string; hostingRenewalAt: string | null; domainExpiry: string | null; lastBackupStatus: string | null }>>([]);
  const [audit, setAudit] = useState<Array<{ id: string; action: string; actorType: string; createdAt: string; org: { name: string } | null }>>([]);
  const [selectedProperty, setSelectedProperty] = useState<string>("");
  const [detail, setDetail] = useState<any>(null);
  const [message, setMessage] = useState("");
  const [inviteLink, setInviteLink] = useState("");
  const [form, setForm] = useState({ name: "", ownerName: "", ownerEmail: "", billingEmail: "" });
  const [propertyForm, setPropertyForm] = useState({ orgId: "", name: "", serviceType: "web-development", platformType: "custom", projectId: "", productionUrl: "" });
  const [inventoryService, setInventoryService] = useState("web-development");

  const projectCount = useMemo(() => orgs.reduce((total, org) => total + org.properties.length, 0), [orgs]);

  async function load() {
    const res = await fetch("/api/admin/portal", { cache: "no-store" });
    const data = await res.json();
    if (!res.ok) {
      setMessage(data.error || "Could not load client portal.");
      return;
    }
    setOrgs(data.orgs || []);
    setTransfers(data.transfers || []);
    setSupport(data.support || []);
    setRenewals(data.renewals || []);
    setAudit(data.audit || []);
  }

  async function loadProperty(id: string) {
    setSelectedProperty(id);
    const res = await fetch(`/api/admin/portal/properties/${id}`, { cache: "no-store" });
    const data = await res.json();
    if (res.ok) {
      setDetail(data);
      setInventoryService(data.property?.serviceType || "web-development");
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function createOrg(event: FormEvent) {
    event.preventDefault();
    setMessage("");
    setInviteLink("");
    const res = await fetch("/api/admin/portal", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const data = await res.json();
    if (!res.ok) {
      setMessage(data.error || "Customer could not be created.");
      return;
    }
    setInviteLink(data.inviteUrl || "");
    setMessage(data.emailed ? "Invitation emailed." : "Customer created. Email failed, share the invite link.");
    setForm({ name: "", ownerName: "", ownerEmail: "", billingEmail: "" });
    await load();
  }

  async function createProperty(event: FormEvent) {
    event.preventDefault();
    const res = await fetch("/api/admin/portal/properties", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(propertyForm),
    });
    const data = await res.json();
    if (!res.ok) {
      setMessage(data.error || "Project could not be created.");
      return;
    }
    setMessage("Project record created.");
    await load();
    await loadProperty(data.property.id);
  }

  async function saveProperty(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedProperty) return;
    const formData = new FormData(event.currentTarget);
    const payload: Record<string, unknown> = {};
    formData.forEach((value, key) => {
      payload[key] = String(value);
    });
    ["handoverReady", "emailIncluded", "capSourceExport", "capDatabaseExport", "capMailboxExport", "capDomainTransfer", "capPlatformOwnerTransfer", "managedHosting", "managedEmail", "managedMaintenance", "serviceSuspended"].forEach((key) => {
      payload[key] = formData.get(key) === "on";
    });
    if (isOwner) {
      payload.fullPaymentConfirmed = formData.get("fullPaymentConfirmed") === "on";
      payload.transferFrozen = formData.get("transferFrozen") === "on";
    }
    const res = await fetch(`/api/admin/portal/properties/${selectedProperty}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    setMessage(res.ok ? "Project record saved." : data.error || "Save failed.");
    if (res.ok) await loadProperty(selectedProperty);
  }

  async function uploadAsset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedProperty) return;
    const formData = new FormData(event.currentTarget);
    const res = await fetch(`/api/admin/portal/properties/${selectedProperty}/assets`, {
      method: "POST",
      body: formData,
    });
    const data = await res.json();
    setMessage(res.ok ? "Handover file uploaded." : data.error || "Upload failed.");
    if (res.ok) await loadProperty(selectedProperty);
  }

  async function unlock() {
    if (!selectedProperty) return;
    const res = await fetch(`/api/admin/portal/properties/${selectedProperty}/unlock`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confirm: true }),
    });
    const data = await res.json();
    setMessage(res.ok ? "Ownership unlocked." : data.error || "Unlock failed.");
    if (res.ok) {
      await load();
      await loadProperty(selectedProperty);
    }
  }

  async function updateTransfer(id: string, status: string) {
    const res = await fetch("/api/admin/portal/transfers", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status }),
    });
    const data = await res.json();
    setMessage(res.ok ? "Transfer updated." : data.error || "Transfer update failed.");
    await load();
  }

  async function updateSupport(id: string, status: string) {
    const res = await fetch("/api/admin/portal/support", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status }),
    });
    const data = await res.json();
    setMessage(res.ok ? "Support request updated." : data.error || "Support update failed.");
    await load();
  }

  async function resendInvite(userId: string) {
    const res = await fetch("/api/admin/portal", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "resend_invite", userId }),
    });
    const data = await res.json();
    setInviteLink(data.inviteUrl || "");
    setMessage(res.ok ? (data.emailed ? "Invitation resent." : "Invite link refreshed. Email failed, share the link.") : data.error || "Invite could not be resent.");
  }

  async function releaseDomain(id: string) {
    const res = await fetch("/api/admin/portal/transfers", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, releaseDomainAuth: true }),
    });
    const data = await res.json();
    setMessage(res.ok ? "Domain authorization released to the customer owner." : data.error || "Release failed.");
    await load();
  }

  const property = detail?.property;

  return (
    <div className="space-y-5 text-slate-900">
      {message ? <p className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 shadow-sm">{message}</p> : null}
      {inviteLink ? (
        <p className="break-all rounded-xl border border-[#0055FF]/20 bg-[#0055FF]/5 px-4 py-3 text-sm text-[#0055FF]">{inviteLink}</p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ["Customers", String(orgs.length)],
          ["Projects", String(projectCount)],
          ["Open transfers", String(transfers.length)],
          ["Open support", String(support.length)],
        ].map(([label, value]) => (
          <div key={label} className={cardClass}>
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
            <p className="mt-2 text-2xl font-semibold text-slate-900">{value}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <form onSubmit={createOrg} className={cardClass}>
          <h3 className="text-base font-semibold text-slate-900">Invite customer</h3>
          <p className="mt-1 text-sm text-slate-500">Create the company account and send the owner login invite.</p>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            <label className={labelClass}>Company name<input className={fieldClass} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></label>
            <label className={labelClass}>Owner name<input className={fieldClass} value={form.ownerName} onChange={(e) => setForm({ ...form, ownerName: e.target.value })} required /></label>
            <label className={labelClass}>Owner email<input className={fieldClass} type="email" value={form.ownerEmail} onChange={(e) => setForm({ ...form, ownerEmail: e.target.value })} required /></label>
            <label className={labelClass}>Billing email<input className={fieldClass} type="email" value={form.billingEmail} onChange={(e) => setForm({ ...form, billingEmail: e.target.value })} /></label>
          </div>
          <button className={`${primaryBtn} mt-4`} type="submit">Create customer and send invite</button>
        </form>

        <form onSubmit={createProperty} className={cardClass}>
          <h3 className="text-base font-semibold text-slate-900">Attach service</h3>
          <p className="mt-1 text-sm text-slate-500">Add a VynTech service record to an existing customer account.</p>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            <label className={labelClass}>
              Customer
              <select className={fieldClass} value={propertyForm.orgId} onChange={(e) => setPropertyForm({ ...propertyForm, orgId: e.target.value })} required>
                <option value="">Select customer</option>
                {orgs.map((org) => <option key={org.id} value={org.id}>{org.name}</option>)}
              </select>
            </label>
            <label className={labelClass}>Project name<input className={fieldClass} value={propertyForm.name} onChange={(e) => setPropertyForm({ ...propertyForm, name: e.target.value })} required /></label>
            <label className={labelClass}>
              Service
              <select
                className={fieldClass}
                value={propertyForm.serviceType}
                onChange={(e) => {
                  const serviceType = e.target.value;
                  setPropertyForm({ ...propertyForm, serviceType, platformType: defaultPlatformForService(serviceType) });
                }}
              >
                {PORTAL_SERVICES.map((service) => (
                  <option key={service.value} value={service.value}>{service.label}</option>
                ))}
              </select>
            </label>
            <label className={labelClass}>
              Platform
              <select className={fieldClass} value={propertyForm.platformType} onChange={(e) => setPropertyForm({ ...propertyForm, platformType: e.target.value })}>
                <PlatformOptions serviceType={propertyForm.serviceType} />
              </select>
            </label>
            <label className={labelClass}>Project ID<input className={fieldClass} value={propertyForm.projectId} onChange={(e) => setPropertyForm({ ...propertyForm, projectId: e.target.value })} placeholder="Optional" /></label>
            <label className={`${labelClass} md:col-span-2`}>Live URL<input className={fieldClass} value={propertyForm.productionUrl} onChange={(e) => setPropertyForm({ ...propertyForm, productionUrl: e.target.value })} /></label>
          </div>
          <button className={`${primaryBtn} mt-4`} type="submit">Create project record</button>
        </form>
      </div>

      <section className={cardClass}>
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Customers</h3>
            <p className="mt-1 text-sm text-slate-500">Open a project to complete inventory, handover, and ownership.</p>
          </div>
        </div>
        <div className="mt-4 space-y-3">
          {orgs.length === 0 ? <p className="text-sm text-slate-500">No customer accounts yet.</p> : null}
          {orgs.map((org) => (
            <div key={org.id} className="rounded-xl border border-slate-200 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-semibold text-slate-900">{org.name}</p>
                  <p className="mt-1 text-sm text-slate-500">{org.billingEmail}</p>
                </div>
                <Badge tone={org.status === "active" ? "green" : "amber"}>{pretty(org.status)}</Badge>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {org.users.map((user) => (
                  <Badge key={user.id}>{user.name} · {pretty(user.role)} · {pretty(user.status)}</Badge>
                ))}
              </div>
              {org.users.filter((user) => user.status === "invited").map((user) => (
                <button key={user.id} type="button" onClick={() => void resendInvite(user.id)} className={`${secondaryBtn} mt-3`}>
                  Resend invite to {user.email}
                </button>
              ))}
              <div className="mt-4 grid gap-2 md:grid-cols-2">
                {org.properties.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => void loadProperty(item.id)}
                    className={`rounded-xl border px-4 py-3 text-left transition ${selectedProperty === item.id ? "border-[#0055FF] bg-[#0055FF]/5" : "border-slate-200 hover:border-slate-300"}`}
                  >
                    <p className="font-medium text-slate-900">{item.name}</p>
                    <p className="mt-1 text-xs text-slate-500">{serviceLabel(item.serviceType || "web-development")} · {platformLabel(item.platformType)} · {item.domainName || "No domain recorded"}</p>
                    <div className="mt-2">
                      <Badge tone={item.ownershipStatus === "owned" ? "green" : "amber"}>{pretty(item.ownershipStatus)}</Badge>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      {property ? (
        <form key={property.id} onSubmit={saveProperty} className={cardClass}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-slate-900">{property.name}</h3>
              <p className="mt-1 text-sm text-slate-500">{detail.payment?.detail}</p>
            </div>
            <Badge tone={property.ownershipStatus === "owned" ? "green" : "amber"}>{pretty(property.ownershipStatus || "locked")}</Badge>
          </div>
          {(detail.gaps || []).length > 0 ? (
            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
              <p className="text-sm font-medium text-amber-900">Inventory still incomplete</p>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-amber-900">
                {(detail.gaps || []).map((gap: string) => <li key={gap}>{gap}</li>)}
              </ul>
            </div>
          ) : (
            <p className="mt-4 text-sm text-emerald-700">Inventory is complete for ownership review.</p>
          )}
          <div className="mt-5 grid gap-3 md:grid-cols-2">
            <label className={labelClass}>
              Service
              <select
                name="serviceType"
                value={inventoryService}
                onChange={(e) => setInventoryService(e.target.value)}
                className={fieldClass}
              >
                {PORTAL_SERVICES.map((service) => (
                  <option key={service.value} value={service.value}>{service.label}</option>
                ))}
              </select>
            </label>
            <label className={labelClass}>
              Platform
              <select
                name="platformType"
                key={`${property.id}-${inventoryService}`}
                defaultValue={
                  platformsForService(inventoryService).some((item) => item.value === property.platformType)
                    ? property.platformType
                    : defaultPlatformForService(inventoryService)
                }
                className={fieldClass}
              >
                <PlatformOptions serviceType={inventoryService} />
              </select>
            </label>
            {INVENTORY_FIELDS.map(([key, label]) => (
              <label key={key} className={labelClass}>
                {label}
                <input name={key} defaultValue={property[key] || ""} className={fieldClass} />
              </label>
            ))}
            {DATE_FIELDS.map(([key, label]) => (
              <label key={key} className={labelClass}>
                {label}
                <input type="date" name={key} defaultValue={property[key] ? String(property[key]).slice(0, 10) : ""} className={fieldClass} />
              </label>
            ))}
          </div>
          <div className="mt-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {[
              ["handoverReady", "Handover package ready", property.handoverReady],
              ["emailIncluded", "Email included", property.emailIncluded],
              ["capSourceExport", "Source export", property.capSourceExport],
              ["capDatabaseExport", "Database export", property.capDatabaseExport],
              ["capMailboxExport", "Mailbox export", property.capMailboxExport],
              ["capDomainTransfer", "Domain transfer", property.capDomainTransfer],
              ["capPlatformOwnerTransfer", "Platform owner transfer", property.capPlatformOwnerTransfer],
              ["managedHosting", "Managed hosting", property.managedHosting],
              ["managedEmail", "Managed email", property.managedEmail],
              ["managedMaintenance", "Maintenance", property.managedMaintenance],
              ["serviceSuspended", "Suspend managed service", property.serviceSuspended],
            ].map(([key, label, checked]) => (
              <label key={String(key)} className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700">
                <input type="checkbox" name={String(key)} defaultChecked={Boolean(checked)} />
                {label}
              </label>
            ))}
            {isOwner ? (
              <label className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700">
                <input type="checkbox" name="fullPaymentConfirmed" defaultChecked={property.fullPaymentConfirmed} />
                Full payment confirmed
              </label>
            ) : null}
            {isOwner ? (
              <label className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700">
                <input type="checkbox" name="transferFrozen" defaultChecked={property.transferFrozen} />
                Freeze transfer during payment review
              </label>
            ) : null}
          </div>
          {isOwner ? (
            <label className={`${labelClass} mt-4`}>
              Domain authorization code
              <input name="domainAuthCode" className={fieldClass} placeholder="Stored encrypted. Leave blank to keep the current code." />
            </label>
          ) : null}
          <div className="mt-5 flex flex-wrap gap-3">
            <button className={primaryBtn} type="submit">Save inventory</button>
            {isOwner ? (
              <button type="button" onClick={() => void unlock()} className="rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-800 hover:bg-emerald-100">
                Unlock ownership
              </button>
            ) : (
              <p className="self-center text-sm text-slate-500">Only the owner can unlock ownership or store domain authorization.</p>
            )}
          </div>
        </form>
      ) : null}

      {selectedProperty ? (
        <form onSubmit={uploadAsset} className={cardClass}>
          <h3 className="text-base font-semibold text-slate-900">Upload handover file</h3>
          <p className="mt-1 text-sm text-slate-500">Add the package the customer will download after ownership unlock.</p>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            <label className={labelClass}>
              Package type
              <select name="kind" className={fieldClass}>
                <option value="files">Website files</option>
                <option value="source">Source</option>
                <option value="database">Database</option>
                <option value="backup">Backup</option>
                <option value="receipt">Receipt</option>
                <option value="other">Other</option>
              </select>
            </label>
            <label className={labelClass}>
              File
              <input type="file" name="file" required className={`${fieldClass} file:mr-3 file:rounded-md file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-sm`} />
            </label>
          </div>
          {detail?.property?.assets?.length ? (
            <div className="mt-4 space-y-2">
              {detail.property.assets.map((asset: { id: string; fileName: string; kind: string }) => (
                <p key={asset.id} className="text-sm text-slate-600">{asset.fileName} · {pretty(asset.kind)}</p>
              ))}
            </div>
          ) : null}
          <button className={`${primaryBtn} mt-4`} type="submit">Upload file</button>
        </form>
      ) : null}

      <div className="grid gap-5 xl:grid-cols-2">
        <section className={cardClass}>
          <h3 className="text-base font-semibold text-slate-900">Open transfers</h3>
          {transfers.length === 0 ? <p className="mt-3 text-sm text-slate-500">No transfer requests are open.</p> : null}
          <div className="mt-3 space-y-3">
            {transfers.map((item) => (
              <div key={item.id} className="rounded-xl border border-slate-200 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-medium text-slate-900">{item.org.name} · {item.property.name}</p>
                  <Badge tone="blue">{pretty(item.status)}</Badge>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" className={secondaryBtn} onClick={() => void updateTransfer(item.id, "package_ready")}>Package ready</button>
                  <button type="button" className={secondaryBtn} onClick={() => void updateTransfer(item.id, "closed")}>Close</button>
                  <button type="button" className={secondaryBtn} onClick={() => void updateTransfer(item.id, "cancelled")}>Cancel</button>
                  {isOwner && item.moveDomain ? (
                    <button type="button" className={secondaryBtn} onClick={() => void releaseDomain(item.id)}>Release domain code</button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className={cardClass}>
          <h3 className="text-base font-semibold text-slate-900">Open support</h3>
          {support.length === 0 ? <p className="mt-3 text-sm text-slate-500">No support requests are open.</p> : null}
          <div className="mt-3 space-y-3">
            {support.map((item) => (
              <div key={item.id} className="rounded-xl border border-slate-200 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-medium text-slate-900">{item.subject}</p>
                  <Badge>{pretty(item.status)}</Badge>
                </div>
                <p className="mt-1 text-sm text-slate-500">{item.org.name}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" className={secondaryBtn} onClick={() => void updateSupport(item.id, "in_progress")}>In progress</button>
                  <button type="button" className={secondaryBtn} onClick={() => void updateSupport(item.id, "closed")}>Close</button>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <section className={cardClass}>
          <h3 className="text-base font-semibold text-slate-900">Renewals and backup alerts</h3>
          {renewals.length === 0 ? <p className="mt-3 text-sm text-slate-500">No renewal or backup alerts.</p> : null}
          <div className="mt-3 space-y-2">
            {renewals.map((item) => (
              <div key={item.id} className="rounded-xl border border-slate-200 px-4 py-3 text-sm text-slate-700">
                <p className="font-medium text-slate-900">{item.name}</p>
                <p className="mt-1 text-slate-500">
                  Hosting {item.hostingRenewalAt ? String(item.hostingRenewalAt).slice(0, 10) : "not recorded"} · Domain {item.domainExpiry ? String(item.domainExpiry).slice(0, 10) : "not recorded"} · Backup {item.lastBackupStatus || "not recorded"}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section className={cardClass}>
          <h3 className="text-base font-semibold text-slate-900">Recent audit</h3>
          {audit.length === 0 ? <p className="mt-3 text-sm text-slate-500">No portal activity recorded yet.</p> : null}
          <div className="mt-3 space-y-2">
            {audit.map((item) => (
              <div key={item.id} className="rounded-xl border border-slate-200 px-4 py-3 text-sm">
                <p className="font-medium text-slate-900">{pretty(item.action)}</p>
                <p className="mt-1 text-slate-500">{String(item.createdAt).slice(0, 10)} · {item.org?.name || "Account"} · {pretty(item.actorType)}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
