"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";

export function OrganizationForm({ name, billingEmail, canManage }: { name: string; billingEmail: string; canManage: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    const form = new FormData(e.currentTarget);
    const res = await fetch("/api/settings/organization", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: String(form.get("name") ?? ""), billingEmail: String(form.get("billingEmail") ?? "") }),
    });
    const json = (await res.json()) as { error?: string };
    setBusy(false);
    if (!res.ok) return setNotice({ kind: "err", text: json.error ?? "Update failed" });
    setNotice({ kind: "ok", text: "Organization settings saved." });
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <div>
        <label className="label" htmlFor="org-name">Workspace name</label>
        <input id="org-name" name="name" className="input" defaultValue={name} minLength={2} maxLength={80} disabled={!canManage} required />
      </div>
      <div>
        <label className="label" htmlFor="org-billing">Billing email</label>
        <input id="org-billing" name="billingEmail" type="email" className="input" defaultValue={billingEmail} placeholder="billing@company.com" disabled={!canManage} />
        <p className="mt-1 text-[11px] text-muted">Invoices and plan notices are addressed to this email.</p>
      </div>
      {notice ? (
        <p className={`text-[12px] ${notice.kind === "ok" ? "text-green" : "text-rose"}`}>{notice.text}</p>
      ) : null}
      {canManage ? (
        <button className="btn-primary" disabled={busy}>
          {busy ? <Loader2 className="size-3.5 animate-spin" /> : null} Save changes
        </button>
      ) : (
        <p className="text-[11px] text-muted">Only owners and admins can change organization settings.</p>
      )}
    </form>
  );
}

export function ProfileForm({ name }: { name: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    const form = new FormData(e.currentTarget);
    const res = await fetch("/api/settings/profile", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: String(form.get("name") ?? "") }),
    });
    const json = (await res.json()) as { error?: string };
    setBusy(false);
    if (!res.ok) return setNotice({ kind: "err", text: json.error ?? "Update failed" });
    setNotice({ kind: "ok", text: "Profile updated." });
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <div>
        <label className="label" htmlFor="profile-name">Your name</label>
        <input id="profile-name" name="name" className="input" defaultValue={name} minLength={2} maxLength={80} required />
      </div>
      {notice ? (
        <p className={`text-[12px] ${notice.kind === "ok" ? "text-green" : "text-rose"}`}>{notice.text}</p>
      ) : null}
      <button className="btn-primary" disabled={busy}>
        {busy ? <Loader2 className="size-3.5 animate-spin" /> : null} Save profile
      </button>
    </form>
  );
}

export function NewWorkspaceForm() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const form = new FormData(e.currentTarget);
    const res = await fetch("/api/orgs", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: String(form.get("name") ?? "") }),
    });
    const json = (await res.json()) as { error?: string };
    if (!res.ok) {
      setBusy(false);
      return setError(json.error ?? "Could not create workspace");
    }
    window.location.href = "/dashboard";
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <div>
        <label className="label" htmlFor="ws-name">Workspace name</label>
        <input id="ws-name" name="name" className="input" placeholder="Acme Marketing" minLength={2} maxLength={80} required autoFocus />
      </div>
      {error ? <p className="text-[12px] text-rose">{error}</p> : null}
      <button className="btn-primary w-full justify-center" disabled={busy}>
        {busy ? <Loader2 className="size-3.5 animate-spin" /> : null} Create workspace
      </button>
    </form>
  );
}
