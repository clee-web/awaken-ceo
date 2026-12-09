"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus, RefreshCw, Trash2 } from "lucide-react";

export function TrackKeywordForm({ websites }: { websites: { id: string; name: string }[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const form = new FormData(e.currentTarget);
    const res = await fetch("/api/tracked-keywords", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        websiteId: form.get("websiteId"),
        phrase: form.get("phrase"),
        country: form.get("country"),
        location: form.get("location") || undefined,
        device: form.get("device"),
      }),
    });
    const json = (await res.json()) as { error?: string };
    setBusy(false);
    if (!res.ok) return setError(json.error ?? "Could not track the keyword");
    setOpen(false);
    router.refresh();
  }

  return (
    <div>
      {!open ? (
        <button className="btn" onClick={() => setOpen(true)}><Plus className="size-4" /> Track keyword</button>
      ) : (
        <form onSubmit={submit} className="grid gap-2 sm:grid-cols-6">
          <select name="websiteId" className="input h-8 text-[12px]" required>
            {websites.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
          </select>
          <input name="phrase" className="input h-8 text-[12px] sm:col-span-2" placeholder="keyword phrase" required minLength={2} />
          <select name="country" className="input h-8 text-[12px]" defaultValue="US">
            {["US", "GB", "KE", "NG", "ZA", "IN", "DE", "FR", "CA", "AU", "AE"].map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <input name="location" className="input h-8 text-[12px]" placeholder="city / local pack (optional)" maxLength={120} />
          <div className="flex gap-2">
            <select name="device" className="input h-8 w-24 text-[12px]" defaultValue="desktop">
              <option value="desktop">Desktop</option>
              <option value="mobile">Mobile</option>
            </select>
            <button className="btn btn-primary h-8 px-2.5 text-[11px]" type="submit" disabled={busy}>
              {busy ? <Loader2 className="size-3.5 animate-spin" /> : null} Add
            </button>
          </div>
          {error ? <div className="sm:col-span-6 rounded-lg border border-rose/40 bg-rose/10 px-3 py-2 text-[11px] text-rose">{error}</div> : null}
        </form>
      )}
    </div>
  );
}

export function KeywordActions({ keywordId }: { keywordId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);

  async function check() {
    setBusy("check");
    await fetch(`/api/tracked-keywords/${keywordId}/check`, { method: "POST" });
    setBusy(null);
    router.refresh();
  }

  async function remove() {
    if (!confirm("Stop tracking this keyword and delete its history?")) return;
    setBusy("delete");
    await fetch(`/api/tracked-keywords/${keywordId}`, { method: "DELETE" });
    setBusy(null);
    router.refresh();
  }

  return (
    <div className="flex items-center gap-1.5">
      <button className="btn h-7 px-2 text-[11px]" onClick={check} disabled={!!busy} title="Check rank now">
        <RefreshCw className={`size-3.5 ${busy === "check" ? "animate-spin" : ""}`} /> Check
      </button>
      <button className="btn btn-danger h-7 px-2 text-[11px]" onClick={remove} disabled={!!busy}>
        <Trash2 className="size-3.5" />
      </button>
    </div>
  );
}
