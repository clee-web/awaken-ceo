"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, Trash2, Upload } from "lucide-react";

export default function ProjectActions({ projectId, status, wpConnected }: { projectId: string; status: string; wpConnected: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function approve() {
    setBusy("approve");
    await fetch(`/api/content-projects/${projectId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ status: "approved" }),
    });
    setBusy(null);
    router.refresh();
  }

  async function push() {
    setBusy("push");
    setError(null);
    const res = await fetch(`/api/content-projects/${projectId}/publish`, { method: "POST" });
    const json = (await res.json()) as { message?: string; error?: string };
    setBusy(null);
    if (!res.ok) return setError(json.error ?? "Push failed");
    setMessage(json.message ?? "Pushed to WordPress as a draft.");
    router.refresh();
  }

  async function remove() {
    if (!confirm("Delete this content project?")) return;
    setBusy("delete");
    await fetch(`/api/content-projects/${projectId}`, { method: "DELETE" });
    setBusy(null);
    router.refresh();
  }

  return (
    <div>
      <div className="flex items-center gap-1.5">
        {status === "draft" ? (
          <button className="btn h-7 px-2 text-[11px]" onClick={approve} disabled={!!busy} title="Approve for publishing">
            {busy === "approve" ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />} Approve
          </button>
        ) : null}
        <button
          className="btn h-7 px-2 text-[11px]"
          onClick={push}
          disabled={!!busy || status !== "approved"}
          title={status !== "approved" ? "Approve the content first" : wpConnected ? "Push a draft to WordPress" : "WordPress is not connected"}
        >
          {busy === "push" ? <Loader2 className="size-3.5 animate-spin" /> : <Upload className="size-3.5" />} Push to WP
        </button>
        <button className="btn btn-danger h-7 px-2 text-[11px]" onClick={remove} disabled={!!busy}>
          <Trash2 className="size-3.5" />
        </button>
      </div>
      {!wpConnected && status === "approved" ? <div className="mt-1 text-[10px] text-amber">WordPress not connected</div> : null}
      {message ? <div className="mt-1 text-[10px] text-green">{message}</div> : null}
      {error ? <div className="mt-1 text-[10px] text-rose">{error}</div> : null}
    </div>
  );
}
