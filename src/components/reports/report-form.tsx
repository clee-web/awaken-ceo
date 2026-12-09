"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { FileText, Loader2 } from "lucide-react";

const kinds = [
  { value: "seo", label: "SEO audit report" },
  { value: "campaign", label: "Campaign performance" },
  { value: "traffic", label: "Traffic report" },
  { value: "full", label: "Full growth report" },
];

export default function ReportForm({ websites }: { websites: { id: string; name: string }[] }) {
  const router = useRouter();
  const [websiteId, setWebsiteId] = useState("");
  const [kind, setKind] = useState("full");
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await fetch("/api/reports", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ websiteId: websiteId || null, kind, title }),
    });
    const json = (await res.json()) as { error?: string };
    setBusy(false);
    if (!res.ok) return setError(json.error ?? "Could not create the report");
    setTitle("");
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="grid gap-3 sm:grid-cols-4">
      <div>
        <label className="label">Website</label>
        <select className="input" value={websiteId} onChange={(e) => setWebsiteId(e.target.value)}>
          <option value="">All websites</option>
          {websites.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
        </select>
      </div>
      <div>
        <label className="label">Type</label>
        <select className="input" value={kind} onChange={(e) => setKind(e.target.value)}>
          {kinds.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
        </select>
      </div>
      <div>
        <label className="label">Title</label>
        <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="November growth report" required minLength={2} />
      </div>
      <div className="flex items-end">
        <button className="btn btn-primary w-full" type="submit" disabled={busy}>
          {busy ? <Loader2 className="size-4 animate-spin" /> : <FileText className="size-4" />} Generate PDF
        </button>
      </div>
      {error ? <div className="sm:col-span-4 rounded-lg border border-rose/40 bg-rose/10 px-3 py-2 text-[11px] text-rose">{error}</div> : null}
    </form>
  );
}
