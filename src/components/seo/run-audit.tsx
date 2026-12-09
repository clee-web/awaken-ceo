"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Play } from "lucide-react";

export default function RunAudit({
  websites,
  defaultWebsiteId,
}: {
  websites: { id: string; name: string; status: string }[];
  defaultWebsiteId?: string;
}) {
  const router = useRouter();
  const [websiteId, setWebsiteId] = useState(defaultWebsiteId ?? websites[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const selected = websites.find((w) => w.id === websiteId);

  async function run() {
    setBusy(true);
    setError(null);
    const res = await fetch("/api/audits", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ websiteId }),
    });
    const json = (await res.json()) as { audit?: { id: string }; error?: string };
    setBusy(false);
    if (!res.ok || !json.audit) return setError(json.error ?? "Could not start the audit");
    router.push(`/seo/${json.audit.id}`);
    router.refresh();
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <select className="input max-w-xs" value={websiteId} onChange={(e) => setWebsiteId(e.target.value)}>
          {websites.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name} {w.status !== "verified" ? "(unverified)" : ""}
            </option>
          ))}
        </select>
        <button className="btn btn-primary" onClick={run} disabled={busy || !websiteId}>
          {busy ? <Loader2 className="size-4 animate-spin" /> : <Play className="size-4" />}
          Run audit
        </button>
      </div>
      {selected && selected.status !== "verified" ? (
        <p className="mt-2 text-[11px] text-amber">This website is not verified yet. Verify ownership on its website page before crawling.</p>
      ) : null}
      {error ? <div className="mt-2 rounded-lg border border-rose/40 bg-rose/10 px-3 py-2 text-[12px] text-rose">{error}</div> : null}
      <p className="mt-2 text-[11px] text-muted">
        The crawler fetches up to 25 pages from your site, respects robots.txt and blocks private network addresses. Scores only consider what was measured.
      </p>
    </div>
  );
}
