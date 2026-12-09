"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Archive, Pause, Play, RefreshCw, Rocket } from "lucide-react";

export default function CampaignActions({
  campaignId,
  status,
  launched,
  canManage,
}: {
  campaignId: string;
  status: string;
  launched: boolean;
  canManage: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function call(path: string, label: string, body?: object) {
    setBusy(label);
    setError(null);
    setNotice(null);
    const res = await fetch(`/api/campaigns/${campaignId}/${path}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
    const json = (await res.json()) as { error?: string; message?: string; queued?: boolean; status?: string };
    setBusy(null);
    if (!res.ok) {
      setError(json.error ?? `${label} failed`);
      router.refresh();
      return;
    }
    setNotice(json.message ?? json.status ?? (json.queued ? "Sync queued." : "Done."));
    router.refresh();
  }

  const canLaunch = ["draft", "failed", "rejected"].includes(status);
  const canPause = status === "active" || status === "scheduled";
  const canResume = status === "paused" || status === "pending_review" || status === "scheduled";
  const canSync = launched && !["draft", "creating", "archived"].includes(status);
  const canArchive = !["active", "archived", "creating"].includes(status);

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        {canLaunch ? (
          <button className="btn btn-primary" disabled={!!busy || !canManage} onClick={() => call("launch", "Launch")}>
            <Rocket className="size-4" /> {busy === "Launch" ? "Contacting provider…" : "Launch campaign"}
          </button>
        ) : null}
        {canPause ? (
          <button className="btn" disabled={!!busy} onClick={() => call("state", "Pause", { action: "pause" })}>
            <Pause className="size-4" /> Pause
          </button>
        ) : null}
        {canResume ? (
          <button className="btn btn-green" disabled={!!busy} onClick={() => call("state", "Resume", { action: "resume" })}>
            <Play className="size-4" /> Resume
          </button>
        ) : null}
        {canSync ? (
          <button className="btn" disabled={!!busy} onClick={() => call("sync", "Sync")}>
            <RefreshCw className={`size-4 ${busy === "Sync" ? "animate-spin" : ""}`} /> Sync now
          </button>
        ) : null}
        {canArchive ? (
          <button className="btn btn-danger" disabled={!!busy || !canManage} onClick={() => call("archive", "Archive")}>
            <Archive className="size-4" /> Archive
          </button>
        ) : null}
      </div>
      {error ? <div className="mt-2 rounded-lg border border-rose/40 bg-rose/10 px-3 py-2 text-[12px] text-rose">{error}</div> : null}
      {notice ? <div className="mt-2 rounded-lg border border-green/40 bg-green/10 px-3 py-2 text-[12px] text-green">{notice}</div> : null}
    </div>
  );
}
