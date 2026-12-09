"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, RefreshCw } from "lucide-react";

export default function BacklinkSync({ websiteId, configured }: { websiteId: string; configured: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function sync() {
    setBusy(true);
    setError(null);
    setMessage(null);
    const res = await fetch("/api/backlinks/sync", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ websiteId }),
    });
    const json = (await res.json()) as { message?: string; error?: string };
    setBusy(false);
    if (!res.ok) return setError(json.error ?? "Sync failed");
    setMessage(json.message ?? "Backlink sync queued. Records update as the worker finishes.");
    router.refresh();
  }

  return (
    <div>
      <button className="btn" onClick={sync} disabled={busy || !configured}>
        {busy ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />} Sync backlinks
      </button>
      {message ? <span className="ml-2 text-[11px] text-green">{message}</span> : null}
      {error ? <div className="mt-2 rounded-lg border border-rose/40 bg-rose/10 px-3 py-2 text-[11px] text-rose">{error}</div> : null}
    </div>
  );
}
