"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus, Trash2 } from "lucide-react";

export function AddCompetitor({ websites }: { websites: { id: string; name: string }[] }) {
  const router = useRouter();
  const [websiteId, setWebsiteId] = useState(websites[0]?.id ?? "");
  const [domain, setDomain] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await fetch("/api/competitors", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ websiteId, domain }),
    });
    const json = (await res.json()) as { error?: string };
    setBusy(false);
    if (!res.ok) return setError(json.error ?? "Could not analyze the competitor");
    setDomain("");
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="flex flex-wrap items-end gap-2">
      <div>
        <label className="label">Your website</label>
        <select className="input w-44" value={websiteId} onChange={(e) => setWebsiteId(e.target.value)}>
          {websites.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
        </select>
      </div>
      <div className="min-w-[220px] flex-1">
        <label className="label">Competitor domain</label>
        <input className="input" value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="competitor.com" required minLength={3} />
      </div>
      <button className="btn btn-primary" type="submit" disabled={busy}>
        {busy ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />} Analyse homepage
      </button>
      {error ? <div className="w-full rounded-lg border border-rose/40 bg-rose/10 px-3 py-2 text-[11px] text-rose">{error}</div> : null}
    </form>
  );
}

export function DeleteCompetitor({ competitorId }: { competitorId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function remove() {
    if (!confirm("Remove this competitor?")) return;
    setBusy(true);
    await fetch(`/api/competitors/${competitorId}`, { method: "DELETE" });
    setBusy(false);
    router.refresh();
  }
  return (
    <button className="btn btn-danger h-7 px-2 text-[11px]" onClick={remove} disabled={busy}>
      <Trash2 className="size-3.5" />
    </button>
  );
}
