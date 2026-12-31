"use client";

import { FormEvent, ReactNode, useEffect, useMemo, useState } from "react";
import {
  PORTAL_PLATFORM_GROUPS_BY_SERVICE,
  PORTAL_SERVICES,
  defaultPlatformForService,
  CREATE_MANAGER_PROJECT,
  isSeoService,
  platformLabel,
  platformsForService,
  serviceLabel,
} from "@/lib/portal/format";
import { retainerLabel } from "@/lib/seo/constants";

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
    productionUrl?: string | null;
    seoEngagement?: { id: string; retainerStatus: string; targetMarket: string | null } | null;
  }[];
};

const fieldClass =
  "mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-[#0055FF] focus:ring-2 focus:ring-[#0055FF]/15";
const fieldErrorClass =
  "mt-1 w-full rounded-lg border border-red-400 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-red-500 focus:ring-2 focus:ring-red-200";
const labelClass = "block text-xs font-medium text-slate-600";
const cardClass = "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm";
const primaryBtn =
  "inline-flex items-center justify-center rounded-lg bg-[#0055FF] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#0046d4]";
const secondaryBtn =
  "inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50";
const dangerBtn =
  "inline-flex items-center justify-center rounded-lg border border-red-200 bg-white px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-50";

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

type Notice = { tone: "success" | "error"; text: string };

async function readApi(res: Response): Promise<{ ok: boolean; status: number; data: any }> {
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

function requestError(status: number, data: any, fallback: string): string {
  if (status === 401) return "Your admin session has expired. Sign in again.";
  if (status === 403 && (!data?.error || data.error === "Forbidden" || data.error === "Unauthorized")) {
    return "You do not have permission to do this.";
  }
  if (typeof data?.error === "string" && data.error.trim()) return data.error;
  if (status === 403) return "You do not have permission to do this.";
  return fallback;
}

function NoticeBanner({ notice }: { notice: Notice | null }) {
  if (!notice) return null;
  const styles =
    notice.tone === "error"
      ? "border-red-200 bg-red-50 text-red-800"
      : "border-emerald-200 bg-emerald-50 text-emerald-800";
  return (
    <p role={notice.tone === "error" ? "alert" : "status"} className={`rounded-xl border px-4 py-3 text-sm ${styles}`}>
      {notice.text}
    </p>
  );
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

function Badge({ children, tone = "slate" }: { children: ReactNode; tone?: "slate" | "blue" | "green" | "amber" | "red" }) {
  const tones = {
    slate: "bg-slate-100 text-slate-700",
    blue: "bg-[#0055FF]/10 text-[#0055FF]",
    green: "bg-emerald-50 text-emerald-700",
    amber: "bg-amber-50 text-amber-800",
    red: "bg-red-50 text-red-700",
  };
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${tones[tone]}`}>{children}</span>;
}

function orgTone(status: string): "green" | "amber" | "red" {
  if (status === "active") return "green";
  if (status === "suspended" || status === "archived") return "red";
  return "amber";
}

function userTone(status: string): "green" | "amber" | "red" | "slate" {
  if (status === "active") return "green";
  if (status === "invited") return "amber";
  if (status === "disabled") return "red";
  return "slate";
}

export default function CustomerPortalSection({ isOwner }: { isOwner: boolean }) {
  const [orgs, setOrgs] = useState<Org[]>([]);
  const [transfers, setTransfers] = useState<Array<{ id: string; status: string; moveDomain: boolean; property: { name: string }; org: { name: string } }>>([]);
  const [support, setSupport] = useState<Array<{ id: string; subject: string; status: string; org: { name: string } }>>([]);
  const [supportReply, setSupportReply] = useState<Record<string, string>>({});
  const [renewals, setRenewals] = useState<Array<{ id: string; name: string; hostingRenewalAt: string | null; domainExpiry: string | null; lastBackupStatus: string | null }>>([]);
  const [audit, setAudit] = useState<Array<{ id: string; action: string; actorType: string; createdAt: string; org: { name: string } | null }>>([]);
  const [selectedProperty, setSelectedProperty] = useState<string>("");
  const [detail, setDetail] = useState<any>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [ownerEmailError, setOwnerEmailError] = useState("");
  const [projectError, setProjectError] = useState("");
  const [inviteLink, setInviteLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [inviteUserForm, setInviteUserForm] = useState({ orgId: "", name: "", email: "", role: "viewer" });
  const [inviteUserError, setInviteUserError] = useState("");
  const [form, setForm] = useState({ name: "", ownerName: "", ownerEmail: "", billingEmail: "" });
  const [propertyForm, setPropertyForm] = useState({ orgId: "", name: "", serviceType: "web-development", platformType: "custom", projectId: CREATE_MANAGER_PROJECT, productionUrl: "" });
  const [inventoryService, setInventoryService] = useState("web-development");
  const [managerProjects, setManagerProjects] = useState<Array<{
    id: string;
    projectName: string;
    status: string;
    companyName: string | null;
    clientName: string;
    clientEmail: string;
    customerProperties: { id: string; name: string }[];
  }>>([]);

  const projectCount = useMemo(() => orgs.reduce((total, org) => total + org.properties.length, 0), [orgs]);

  function emailsForOrg(orgId: string): Set<string> {
    const org = orgs.find((item) => item.id === orgId);
    if (!org) return new Set();
    return new Set(
      [org.billingEmail, ...org.users.map((user) => user.email)]
        .map((email) => email.trim().toLowerCase())
        .filter(Boolean)
    );
  }

  function managerProjectsForOrg(orgId: string, currentPropertyId?: string) {
    const emails = emailsForOrg(orgId);
    return managerProjects.filter((project) => {
      const linkedHere = currentPropertyId
        ? project.customerProperties.some((item) => item.id === currentPropertyId)
        : false;
      return linkedHere || emails.has(String(project.clientEmail || "").trim().toLowerCase());
    });
  }

  async function load() {
    try {
      const res = await fetch("/api/admin/portal", { cache: "no-store" });
      const { ok, status, data } = await readApi(res);
      if (!ok) {
        setNotice({ tone: "error", text: requestError(status, data, "Could not load client portal.") });
        return;
      }
      setOrgs(data.orgs || []);
      setTransfers(data.transfers || []);
      setSupport(data.support || []);
      setRenewals(data.renewals || []);
      setAudit(data.audit || []);
      setManagerProjects(data.managerProjects || []);
    } catch {
      setNotice({ tone: "error", text: "Could not load client portal. Check your connection and try again." });
    }
  }

  async function loadProperty(id: string) {
    setSelectedProperty(id);
    try {
      const res = await fetch(`/api/admin/portal/properties/${id}`, { cache: "no-store" });
      const { ok, status, data } = await readApi(res);
      if (!ok) {
        setNotice({ tone: "error", text: requestError(status, data, "Project could not be loaded.") });
        return;
      }
      setDetail(data);
      setInventoryService(data.property?.serviceType || "web-development");
    } catch {
      setNotice({ tone: "error", text: "Project could not be loaded. Check your connection and try again." });
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function createOrg(event: FormEvent) {
    event.preventDefault();
    setNotice(null);
    setOwnerEmailError("");
    setInviteLink("");
    setBusy(true);
    try {
      const res = await fetch("/api/admin/portal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const { ok, status, data } = await readApi(res);
      if (!ok) {
        const text = requestError(status, data, "Customer could not be created.");
        setNotice({ tone: "error", text });
        if (data.field === "ownerEmail" || status === 409) setOwnerEmailError(text);
        return;
      }
      setInviteLink(data.inviteUrl || "");
      setNotice({
        tone: "success",
        text: data.emailed ? "Invitation emailed." : "Customer created. Email failed, share the invite link.",
      });
      setForm({ name: "", ownerName: "", ownerEmail: "", billingEmail: "" });
      await load();
    } catch {
      const text = "Customer could not be created. Check your connection and try again.";
      setNotice({ tone: "error", text });
    } finally {
      setBusy(false);
    }
  }

  async function createProperty(event: FormEvent) {
    event.preventDefault();
    setNotice(null);
    setProjectError("");
    setBusy(true);
    try {
      const res = await fetch("/api/admin/portal/properties", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(propertyForm),
      });
      const { ok, status, data } = await readApi(res);
      if (!ok) {
        const text = requestError(status, data, "Project could not be created.");
        setProjectError(text);
        setNotice({ tone: "error", text });
        return;
      }
      setNotice({ tone: "success", text: "Project record created." });
      await load();
      await loadProperty(data.property.id);
    } catch {
      const text = "Project could not be created. Check your connection and try again.";
      setProjectError(text);
      setNotice({ tone: "error", text });
    } finally {
      setBusy(false);
    }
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
      if (event.currentTarget.elements.namedItem(key)) payload[key] = formData.get(key) === "on";
    });
    if (isOwner) {
      if (event.currentTarget.elements.namedItem("fullPaymentConfirmed")) {
        payload.fullPaymentConfirmed = formData.get("fullPaymentConfirmed") === "on";
      }
      if (event.currentTarget.elements.namedItem("transferFrozen")) {
        payload.transferFrozen = formData.get("transferFrozen") === "on";
      }
    }
    try {
      const res = await fetch(`/api/admin/portal/properties/${selectedProperty}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const { ok, status, data } = await readApi(res);
      setNotice({
        tone: ok ? "success" : "error",
        text: ok ? "Project record saved." : requestError(status, data, "Save failed."),
      });
      if (ok) {
        await load();
        await loadProperty(selectedProperty);
      }
    } catch {
      setNotice({ tone: "error", text: "Save failed. Check your connection and try again." });
    }
  }

  async function uploadAsset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedProperty) return;
    const formData = new FormData(event.currentTarget);
    try {
      const res = await fetch(`/api/admin/portal/properties/${selectedProperty}/assets`, {
        method: "POST",
        body: formData,
      });
      const { ok, status, data } = await readApi(res);
      setNotice({
        tone: ok ? "success" : "error",
        text: ok ? "Handover file uploaded." : requestError(status, data, "Upload failed."),
      });
      if (ok) await loadProperty(selectedProperty);
    } catch {
      setNotice({ tone: "error", text: "Upload failed. Check your connection and try again." });
    }
  }

  async function unlock() {
    if (!selectedProperty) return;
    if (!window.confirm("Unlock ownership for this project? The customer owner will be able to download the handover package.")) return;
    try {
      const res = await fetch(`/api/admin/portal/properties/${selectedProperty}/unlock`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: true }),
      });
      const { ok, status, data } = await readApi(res);
      setNotice({
        tone: ok ? "success" : "error",
        text: ok ? "Ownership unlocked." : requestError(status, data, "Unlock failed."),
      });
      if (ok) {
        await load();
        await loadProperty(selectedProperty);
      }
    } catch {
      setNotice({ tone: "error", text: "Unlock failed. Check your connection and try again." });
    }
  }

  async function updateTransfer(id: string, nextStatus: string) {
    try {
      const res = await fetch("/api/admin/portal/transfers", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status: nextStatus }),
      });
      const { ok, status, data } = await readApi(res);
      setNotice({
        tone: ok ? "success" : "error",
        text: ok ? "Transfer updated." : requestError(status, data, "Transfer update failed."),
      });
      await load();
    } catch {
      setNotice({ tone: "error", text: "Transfer update failed. Check your connection and try again." });
    }
  }

  async function updateSupport(id: string, nextStatus: string, reply?: string) {
    try {
      const res = await fetch("/api/admin/portal/support", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status: nextStatus, reply }),
      });
      const { ok, status, data } = await readApi(res);
      setNotice({
        tone: ok ? "success" : "error",
        text: ok ? "Support request updated." : requestError(status, data, "Support update failed."),
      });
      await load();
    } catch {
      setNotice({ tone: "error", text: "Support update failed. Check your connection and try again." });
    }
  }

  async function accessAction(payload: Record<string, unknown>, success: string, confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(true);
    try {
      const res = await fetch("/api/admin/portal/access", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const { ok, status, data } = await readApi(res);
      if (!ok) {
        const text = requestError(status, data, "The access change could not be saved.");
        setNotice({ tone: "error", text });
        if (payload.action === "invite_user") setInviteUserError(text);
        return;
      }
      if (data.inviteUrl) setInviteLink(data.inviteUrl);
      setNotice({
        tone: "success",
        text: data.emailed === false ? `${success} Email failed, share the invite link.` : success,
      });
      setInviteUserError("");
      if (payload.action === "invite_user") setInviteUserForm({ orgId: "", name: "", email: "", role: "viewer" });
      await load();
    } catch {
      const text = "The access change could not be saved. Check your connection and try again.";
      setNotice({ tone: "error", text });
      if (payload.action === "invite_user") setInviteUserError(text);
    } finally {
      setBusy(false);
    }
  }

  async function resendInvite(userId: string) {
    try {
      const res = await fetch("/api/admin/portal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "resend_invite", userId }),
      });
      const { ok, status, data } = await readApi(res);
      if (ok) setInviteLink(data.inviteUrl || "");
      setNotice({
        tone: ok ? "success" : "error",
        text: ok
          ? data.emailed
            ? "Invitation resent."
            : "Invite link refreshed. Email failed, share the link."
          : requestError(status, data, "Invite could not be resent."),
      });
    } catch {
      setNotice({ tone: "error", text: "Invite could not be resent. Check your connection and try again." });
    }
  }

  async function releaseDomain(id: string) {
    try {
      const res = await fetch("/api/admin/portal/transfers", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, releaseDomainAuth: true }),
      });
      const { ok, status, data } = await readApi(res);
      setNotice({
        tone: ok ? "success" : "error",
        text: ok ? "Domain authorization released to the customer owner." : requestError(status, data, "Release failed."),
      });
      await load();
    } catch {
      setNotice({ tone: "error", text: "Release failed. Check your connection and try again." });
    }
  }

  const property = detail?.property;

  return (
    <div className="space-y-5 text-slate-900">
      <NoticeBanner notice={notice} />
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
            <label className={labelClass}>
              Owner email
              <input
                className={ownerEmailError ? fieldErrorClass : fieldClass}
                type="email"
                value={form.ownerEmail}
                onChange={(e) => {
                  setForm({ ...form, ownerEmail: e.target.value });
                  setOwnerEmailError("");
                }}
                required
                aria-invalid={Boolean(ownerEmailError)}
              />
              {ownerEmailError ? <span className="mt-1 block text-xs text-red-700">{ownerEmailError}</span> : null}
            </label>
            <label className={labelClass}>Billing email<input className={fieldClass} type="email" value={form.billingEmail} onChange={(e) => setForm({ ...form, billingEmail: e.target.value })} /></label>
          </div>
          <button className={`${primaryBtn} mt-4`} type="submit" disabled={busy}>{busy ? "Saving..." : "Create customer and send invite"}</button>
        </form>

        <form onSubmit={createProperty} className={cardClass}>
          <h3 className="text-base font-semibold text-slate-900">Attach service</h3>
          <p className="mt-1 text-sm text-slate-500">Add a VynTech service record to an existing customer account. Website services create or link a Project Manager project so the customer can see the delivery stage. Only projects with this customer’s email can be linked.</p>
          {projectError ? <div className="mt-4"><NoticeBanner notice={{ tone: "error", text: projectError }} /></div> : null}
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            <label className={labelClass}>
              Customer
              <select className={fieldClass} value={propertyForm.orgId} onChange={(e) => setPropertyForm({ ...propertyForm, orgId: e.target.value })} required>
                <option value="">Select customer</option>
                {orgs.filter((org) => org.status !== "suspended" && org.status !== "archived").map((org) => <option key={org.id} value={org.id}>{org.name}</option>)}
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
                  setPropertyForm({
                    ...propertyForm,
                    serviceType,
                    platformType: defaultPlatformForService(serviceType),
                    projectId: isSeoService(serviceType) ? "" : CREATE_MANAGER_PROJECT,
                  });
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
            {isSeoService(propertyForm.serviceType) ? null : (
            <label className={labelClass}>
              Project Manager project
              <select className={fieldClass} value={propertyForm.projectId} onChange={(e) => setPropertyForm({ ...propertyForm, projectId: e.target.value })}>
                <option value={CREATE_MANAGER_PROJECT}>Create a new Project Manager project</option>
                <option value="">Not linked yet</option>
                {managerProjectsForOrg(propertyForm.orgId).map((project) => {
                  const linked = project.customerProperties[0];
                  return (
                    <option key={project.id} value={project.id} disabled={Boolean(linked)}>
                      {project.projectName}{project.companyName ? ` · ${project.companyName}` : ""}{linked ? ` · linked to ${linked.name}` : ""}
                    </option>
                  );
                })}
              </select>
            </label>
            )}
            <label className={`${labelClass} md:col-span-2`}>Live URL<input className={fieldClass} value={propertyForm.productionUrl} onChange={(e) => setPropertyForm({ ...propertyForm, productionUrl: e.target.value })} /></label>
          </div>
          <button className={`${primaryBtn} mt-4`} type="submit" disabled={busy}>{busy ? "Saving..." : "Create project record"}</button>
        </form>
      </div>

      <section className={cardClass}>
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Customers</h3>
            <p className="mt-1 text-sm text-slate-500">Manage logins, cancel unused invitations, and open a project to complete inventory, handover, and ownership.</p>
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
                <Badge tone={orgTone(org.status)}>{pretty(org.status)}</Badge>
              </div>
              {org.status === "suspended" || org.status === "archived" ? (
                <p className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
                  Portal login is closed for this customer. Records stay in VynTech. Restore the account to allow sign-in again.
                </p>
              ) : null}
              <div className="mt-4 overflow-hidden rounded-xl border border-slate-200">
                <div className="hidden grid-cols-[1.2fr_1.4fr_0.7fr_0.7fr_1.4fr] gap-3 bg-slate-50 px-4 py-2 text-xs font-medium uppercase tracking-wide text-slate-500 md:grid">
                  <span>User</span>
                  <span>Email</span>
                  <span>Role</span>
                  <span>Status</span>
                  <span>Access</span>
                </div>
                {org.users.length === 0 ? <p className="px-4 py-3 text-sm text-slate-500">No logins on this account. Invite an owner to restore access.</p> : null}
                {org.users.map((user) => (
                  <div key={user.id} className="grid gap-2 border-t border-slate-200 px-4 py-3 md:grid-cols-[1.2fr_1.4fr_0.7fr_0.7fr_1.4fr] md:items-center">
                    <p className="text-sm font-medium text-slate-900">{user.name}</p>
                    <p className="text-sm text-slate-600">{user.email}</p>
                    <p className="text-sm text-slate-600">{pretty(user.role)}</p>
                    <div><Badge tone={userTone(user.status)}>{pretty(user.status)}</Badge></div>
                    <div className="flex flex-wrap gap-2">
                      {user.status === "invited" ? (
                        <>
                          <button type="button" disabled={busy} className={secondaryBtn} onClick={() => void resendInvite(user.id)}>Resend invite</button>
                          <button
                            type="button"
                            disabled={busy}
                            className={dangerBtn}
                            onClick={() => void accessAction(
                              { action: "cancel_invite", userId: user.id },
                              `Invitation cancelled for ${user.email}. That email can be used again.`,
                              `Cancel the invitation for ${user.email}? The invite link will stop working and the email can be reused.`
                            )}
                          >
                            Cancel invite
                          </button>
                        </>
                      ) : null}
                      {user.status === "active" && (user.role !== "owner" || (isOwner && org.users.some((item) => item.id !== user.id && item.role === "owner" && item.status === "active"))) ? (
                        <button
                          type="button"
                          disabled={busy}
                          className={dangerBtn}
                          onClick={() => void accessAction(
                            { action: "disable_user", userId: user.id },
                            `${user.email} can no longer sign in.`,
                            `Disable portal access for ${user.name} (${user.email})? They will be signed out and cannot sign in until access is restored.`
                          )}
                        >
                          Disable access
                        </button>
                      ) : null}
                      {user.status === "disabled" ? (
                        <button
                          type="button"
                          disabled={busy}
                          className={secondaryBtn}
                          onClick={() => void accessAction(
                            { action: "restore_user", userId: user.id },
                            `Access restored for ${user.email}.`,
                            `Restore portal access for ${user.email}?`
                          )}
                        >
                          Restore access
                        </button>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
              {org.status !== "suspended" && org.status !== "archived" ? (
                <form
                  className="mt-4 grid gap-3 rounded-xl border border-slate-200 p-4 md:grid-cols-4"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void accessAction(
                      { action: "invite_user", orgId: org.id, name: inviteUserForm.name, email: inviteUserForm.email, role: inviteUserForm.role },
                      `Invitation created for ${inviteUserForm.email}.`
                    );
                  }}
                >
                  <p className="text-sm font-medium text-slate-900 md:col-span-4">Invite another user</p>
                  {inviteUserForm.orgId === org.id && inviteUserError ? (
                    <div className="md:col-span-4"><NoticeBanner notice={{ tone: "error", text: inviteUserError }} /></div>
                  ) : null}
                  <label className={labelClass}>Name<input className={fieldClass} value={inviteUserForm.orgId === org.id ? inviteUserForm.name : ""} onChange={(e) => setInviteUserForm({ orgId: org.id, name: e.target.value, email: inviteUserForm.orgId === org.id ? inviteUserForm.email : "", role: inviteUserForm.orgId === org.id ? inviteUserForm.role : "viewer" })} required /></label>
                  <label className={labelClass}>Email<input className={fieldClass} type="email" value={inviteUserForm.orgId === org.id ? inviteUserForm.email : ""} onChange={(e) => setInviteUserForm({ orgId: org.id, name: inviteUserForm.orgId === org.id ? inviteUserForm.name : "", email: e.target.value, role: inviteUserForm.orgId === org.id ? inviteUserForm.role : "viewer" })} required /></label>
                  <label className={labelClass}>
                    Role
                    <select className={fieldClass} value={inviteUserForm.orgId === org.id ? inviteUserForm.role : "viewer"} onChange={(e) => setInviteUserForm({ orgId: org.id, name: inviteUserForm.orgId === org.id ? inviteUserForm.name : "", email: inviteUserForm.orgId === org.id ? inviteUserForm.email : "", role: e.target.value })}>
                      <option value="viewer">Viewer</option>
                      <option value="billing">Billing</option>
                      <option value="technical">Technical</option>
                      {isOwner && !org.users.some((user) => user.role === "owner" && user.status !== "disabled") ? <option value="owner">Owner</option> : null}
                    </select>
                  </label>
                  <div className="flex items-end">
                    <button className={primaryBtn} type="submit" disabled={busy}>Send invite</button>
                  </div>
                </form>
              ) : null}
              {isOwner ? (
                <div className="mt-4 flex flex-wrap gap-2">
                  {org.status !== "suspended" && org.status !== "archived" ? (
                    <button
                      type="button"
                      disabled={busy}
                      className={dangerBtn}
                      onClick={() => void accessAction(
                        { action: "suspend_org", orgId: org.id },
                        `${org.name} is suspended. All customer logins are closed.`,
                        `Suspend ${org.name}? Every user on this account will lose portal access. Invoices, files, and ownership records will stay.`
                      )}
                    >
                      Suspend account
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      className={secondaryBtn}
                      onClick={() => void accessAction(
                        { action: "restore_org", orgId: org.id },
                        `${org.name} was restored.`,
                        `Restore portal access for ${org.name}?`
                      )}
                    >
                      Restore account
                    </button>
                  )}
                  {org.status !== "archived" ? (
                    <button
                      type="button"
                      disabled={busy}
                      className={dangerBtn}
                      onClick={() => void accessAction(
                        { action: "archive_org", orgId: org.id },
                        `${org.name} is archived. Customer login is closed and records remain for tax and handover history.`,
                        `Archive ${org.name}? Login will close. Do this only after the customer has left. Records are kept, not deleted.`
                      )}
                    >
                      Archive account
                    </button>
                  ) : null}
                </div>
              ) : (
                <p className="mt-4 text-sm text-slate-500">Only the owner can suspend, restore, or archive a customer account.</p>
              )}
              <div className="mt-4 grid gap-2 md:grid-cols-2">
                {org.properties.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => void loadProperty(item.id)}
                    className={`rounded-xl border px-4 py-3 text-left transition ${selectedProperty === item.id ? "border-[#0055FF] bg-[#0055FF]/5" : "border-slate-200 hover:border-slate-300"}`}
                  >
                    <p className="font-medium text-slate-900">{item.name}</p>
                    <p className="mt-1 text-xs text-slate-500">
                      {serviceLabel(item.serviceType || "web-development")} · {platformLabel(item.platformType)} · {isSeoService(item.serviceType) ? (item.productionUrl || "No live site recorded") : (item.domainName || "No domain recorded")}
                    </p>
                    <div className="mt-2">
                      {isSeoService(item.serviceType) ? (
                        <Badge tone="blue">{item.seoEngagement ? retainerLabel(item.seoEngagement.retainerStatus) : "SEO setup pending"}</Badge>
                      ) : (
                        <Badge tone={item.ownershipStatus === "owned" ? "green" : "amber"}>{pretty(item.ownershipStatus)}</Badge>
                      )}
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
              <p className="mt-1 text-sm text-slate-500">{isSeoService(property.serviceType) ? "Managed SEO retainer" : detail.payment?.detail}</p>
            </div>
            {isSeoService(property.serviceType) ? (
              <Badge tone="blue">{property.seoEngagement ? retainerLabel(property.seoEngagement.retainerStatus) : "SEO setup pending"}</Badge>
            ) : (
              <Badge tone={property.ownershipStatus === "owned" ? "green" : "amber"}>{pretty(property.ownershipStatus || "locked")}</Badge>
            )}
          </div>
          {isSeoService(property.serviceType) ? (
            <p className="mt-4 text-sm text-slate-600">
              Record the live site for this retainer. Team Lead, package, target market, and published reports are set in SEO Approvals.
              {property.seoEngagement
                ? ` Engagement is ${retainerLabel(property.seoEngagement.retainerStatus).toLowerCase()}.`
                : " If one active Team Lead exists, delivery starts automatically. Otherwise assign the Team Lead in SEO Approvals."}
            </p>
          ) : (detail.gaps || []).length > 0 ? (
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
            {(isSeoService(inventoryService)
              ? ([["productionUrl", "Live site URL"]] as Array<[string, string]>)
              : INVENTORY_FIELDS
            ).map(([key, label]) => (
              <label key={key} className={labelClass}>
                {label}
                <input name={key} defaultValue={property[key] || ""} className={fieldClass} />
              </label>
            ))}
            {isSeoService(inventoryService) ? null : (
              <label className={labelClass}>
                Project Manager project
                <select name="projectId" defaultValue={property.projectId || CREATE_MANAGER_PROJECT} className={fieldClass}>
                  <option value={CREATE_MANAGER_PROJECT}>Create a new Project Manager project</option>
                  <option value="">Not linked yet</option>
                  {managerProjectsForOrg(property.orgId, property.id).map((project) => {
                    const linked = project.customerProperties.find((item) => item.id !== property.id);
                    return (
                      <option key={project.id} value={project.id} disabled={Boolean(linked)}>
                        {project.projectName}{project.companyName ? ` · ${project.companyName}` : ""}{linked ? ` · linked to ${linked.name}` : ""}
                      </option>
                    );
                  })}
                </select>
              </label>
            )}
            {isSeoService(inventoryService) ? null : DATE_FIELDS.map(([key, label]) => (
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
            ].filter(([key]) => !isSeoService(inventoryService) || String(key) === "serviceSuspended").map(([key, label, checked]) => (
              <label key={String(key)} className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700">
                <input type="checkbox" name={String(key)} defaultChecked={Boolean(checked)} />
                {label}
              </label>
            ))}
            {isOwner && !isSeoService(property.serviceType) ? (
              <label className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700">
                <input type="checkbox" name="fullPaymentConfirmed" defaultChecked={property.fullPaymentConfirmed} />
                Full payment confirmed
              </label>
            ) : null}
            {isOwner && !isSeoService(property.serviceType) ? (
              <label className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700">
                <input type="checkbox" name="transferFrozen" defaultChecked={property.transferFrozen} />
                Freeze transfer during payment review
              </label>
            ) : null}
          </div>
          {isOwner && !isSeoService(property.serviceType) ? (
            <label className={`${labelClass} mt-4`}>
              Domain authorization code
              <input name="domainAuthCode" className={fieldClass} placeholder="Stored encrypted. Leave blank to keep the current code." />
            </label>
          ) : null}
          <div className="mt-5 flex flex-wrap gap-3">
            <button className={primaryBtn} type="submit">Save inventory</button>
            {isSeoService(property.serviceType) ? (
              <p className="self-center text-sm text-slate-500">SEO reports and files publish from SEO Approvals. They do not wait for ownership unlock.</p>
            ) : isOwner ? (
              <button type="button" onClick={() => void unlock()} className="rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-800 hover:bg-emerald-100">
                Unlock ownership
              </button>
            ) : (
              <p className="self-center text-sm text-slate-500">Only the owner can unlock ownership or store domain authorization.</p>
            )}
          </div>
        </form>
      ) : null}

      {selectedProperty && property && !isSeoService(property.serviceType) ? (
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
                  {item.status === "submitted" ? (
                    <button type="button" className={secondaryBtn} onClick={() => void updateTransfer(item.id, "identity_checked")}>Identity checked</button>
                  ) : null}
                  {item.status === "submitted" || item.status === "identity_checked" ? (
                    <button type="button" className={secondaryBtn} onClick={() => void updateTransfer(item.id, "package_ready")}>Package ready</button>
                  ) : null}
                  {item.status === "package_ready" || item.status === "downloaded" ? (
                    <button type="button" className={secondaryBtn} onClick={() => void updateTransfer(item.id, "cutover")}>Cutover started</button>
                  ) : null}
                  {item.status === "confirmed" ? (
                    <button type="button" className={secondaryBtn} onClick={() => void updateTransfer(item.id, "closed")}>Close</button>
                  ) : null}
                  {item.status !== "confirmed" ? (
                    <button type="button" className={dangerBtn} onClick={() => void updateTransfer(item.id, "cancelled")}>Cancel</button>
                  ) : null}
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
                <label className="mt-3 block text-sm text-slate-600">
                  Reply
                  <textarea
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    rows={2}
                    value={supportReply[item.id] || ""}
                    onChange={(event) => setSupportReply((current) => ({ ...current, [item.id]: event.target.value }))}
                  />
                </label>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" className={secondaryBtn} onClick={() => void updateSupport(item.id, "in_progress", supportReply[item.id])}>Reply</button>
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
