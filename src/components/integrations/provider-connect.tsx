"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ExternalLink, Loader2 } from "lucide-react";

type Field = { key: string; label: string; secret?: boolean; placeholder?: string; help?: string };

export default function ProviderConnect({
  channel,
  name,
  blurb,
  docsUrl,
  fields,
  status,
  accountName,
  lastError,
  lastVerifiedAt,
  canManage,
}: {
  channel: string;
  name: string;
  blurb: string;
  docsUrl?: string;
  fields: Field[];
  status: string;
  accountName: string | null;
  lastError: string | null;
  lastVerifiedAt: string | null;
  canManage: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const connected = status === "connected";

  async function connect(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const form = new FormData(e.currentTarget);
    const body: Record<string, string> = {};
    for (const f of fields) body[f.key] = String(form.get(f.key) ?? "");
    const res = await fetch(`/api/integrations/${channel}/connect`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const json = (await res.json()) as { error?: string };
    setBusy(false);
    if (!res.ok) return setError(json.error ?? "Connection failed");
    setOpen(false);
    router.refresh();
  }

  async function disconnect() {
    if (!confirm(`Disconnect ${name}? Stored credentials will be deleted.`)) return;
    setBusy(true);
    setError(null);
    const res = await fetch(`/api/integrations/${channel}/disconnect`, { method: "POST" });
    const json = (await res.json()) as { error?: string };
    setBusy(false);
    if (!res.ok) return setError(json.error ?? "Disconnect failed");
    router.refresh();
  }

  return (
    <div className="rounded-xl border border-line bg-surface-2 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[13px] font-medium">{name}</span>
            <span className={`badge ${connected ? "border-green/40 bg-green/10 text-green" : "border-line bg-white/5 text-muted"}`}>
              <span className="size-1.5 rounded-full bg-current" /> {connected ? "connected" : "disconnected"}
            </span>
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-muted">{blurb}</p>
          {connected ? (
            <p className="mt-1.5 text-[11px] text-muted">
              Account: <span className="text-ink">{accountName ?? "unknown"}</span>
              {lastVerifiedAt ? <> · verified {new Date(lastVerifiedAt).toLocaleDateString()}</> : null}
            </p>
          ) : null}
          {lastError ? <p className="mt-1 text-[11px] text-rose">{lastError}</p> : null}
        </div>
        {docsUrl ? (
          <a href={docsUrl} target="_blank" rel="noreferrer" className="text-muted hover:text-ink" aria-label={`${name} documentation`}>
            <ExternalLink className="size-3.5" />
          </a>
        ) : null}
      </div>

      <div className="mt-3 flex items-center gap-2">
        {connected ? (
          <button className="btn btn-danger h-8 px-2.5 text-[11px]" onClick={disconnect} disabled={busy || !canManage}>
            {busy ? <Loader2 className="size-3.5 animate-spin" /> : null} Disconnect
          </button>
        ) : (
          <button className="btn btn-blue h-8 px-2.5 text-[11px]" onClick={() => setOpen(!open)} disabled={!canManage}>
            {open ? "Cancel" : "Connect account"}
          </button>
        )}
        {!canManage ? <span className="text-[10px] text-muted">Admins only</span> : null}
      </div>

      {open && !connected ? (
        <form onSubmit={connect} className="mt-3 grid gap-2.5 border-t border-line pt-3">
          {fields.map((f) => (
            <div key={f.key}>
              <label className="label">{f.label}{f.key === "loginCustomerId" ? "" : " *"}</label>
              <input
                name={f.key}
                type={f.secret ? "password" : "text"}
                className="input h-8 text-[12px]"
                placeholder={f.placeholder}
                required={f.key !== "loginCustomerId"}
                autoComplete="off"
              />
              {f.help ? <p className="mt-1 text-[10px] text-muted">{f.help}</p> : null}
            </div>
          ))}
          <p className="text-[10px] leading-relaxed text-muted">
            Credentials are validated against the provider before saving, encrypted with AES-256-GCM, and never shown again.
          </p>
          {error ? <div className="rounded-lg border border-rose/40 bg-rose/10 px-3 py-2 text-[11px] text-rose">{error}</div> : null}
          <div>
            <button className="btn btn-primary h-8 px-3 text-[11px]" type="submit" disabled={busy}>
              {busy ? <Loader2 className="size-3.5 animate-spin" /> : null} Validate & connect
            </button>
          </div>
        </form>
      ) : null}
      {error && !open ? <div className="mt-2 rounded-lg border border-rose/40 bg-rose/10 px-3 py-2 text-[11px] text-rose">{error}</div> : null}
    </div>
  );
}
