"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, RotateCcw } from "lucide-react";

export function ToggleOrgSuspend({ id, suspended }: { id: string; suspended: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function toggle() {
    if (!confirm(suspended ? "Reactivate this organization?" : "Suspend this organization? Members will be blocked from the app.")) return;
    setBusy(true);
    await fetch(`/api/admin/organizations/${id}/suspend`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ suspended: !suspended }),
    });
    setBusy(false);
    router.refresh();
  }

  return (
    <button className={`btn h-7 px-2 text-[11px] ${suspended ? "btn-green" : "btn-danger"}`} onClick={toggle} disabled={busy}>
      {busy ? <Loader2 className="size-3 animate-spin" /> : null} {suspended ? "Reactivate" : "Suspend"}
    </button>
  );
}

export function ToggleUserSuspend({ id, suspended, self }: { id: string; suspended: boolean; self: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function toggle() {
    if (!confirm(suspended ? "Reactivate this user?" : "Suspend this user and revoke their sessions?")) return;
    setBusy(true);
    await fetch(`/api/admin/users/${id}/suspend`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ suspended: !suspended }),
    });
    setBusy(false);
    router.refresh();
  }

  if (self) return <span className="text-[11px] text-muted">you</span>;
  return (
    <button className={`btn h-7 px-2 text-[11px] ${suspended ? "btn-green" : "btn-danger"}`} onClick={toggle} disabled={busy}>
      {busy ? <Loader2 className="size-3 animate-spin" /> : null} {suspended ? "Reactivate" : "Suspend"}
    </button>
  );
}

export function RetryJob({ id }: { id: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function retry() {
    setBusy(true);
    await fetch(`/api/admin/jobs/${id}/retry`, { method: "POST" });
    setBusy(false);
    router.refresh();
  }

  return (
    <button className="btn-ghost h-7 px-2 text-[11px]" onClick={retry} disabled={busy}>
      {busy ? <Loader2 className="size-3 animate-spin" /> : <RotateCcw className="size-3" />} Retry
    </button>
  );
}
