"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Trash2 } from "lucide-react";

const kinds = [
  { value: "lead", label: "Lead form submission" },
  { value: "purchase", label: "Purchase completed" },
  { value: "registration", label: "Registration" },
  { value: "newsletter", label: "Newsletter subscription" },
  { value: "phone_click", label: "Phone number click" },
  { value: "whatsapp_click", label: "WhatsApp click" },
  { value: "download", label: "Download" },
  { value: "custom", label: "Custom event" },
];

export function GoalManager({
  websiteId,
  goals,
}: {
  websiteId: string;
  goals: { id: string; name: string; kind: string; eventName: string; valueCents: number; currency: string; apiKey: string; active: boolean; count: number }[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const form = new FormData(e.currentTarget);
    const res = await fetch("/api/conversion-goals", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        websiteId,
        name: form.get("name"),
        kind: form.get("kind"),
        eventName: form.get("eventName"),
        valueCents: Math.round(Number(form.get("value") ?? 0) * 100),
        currency: String(form.get("currency") ?? "USD"),
      }),
    });
    const json = (await res.json()) as { error?: string };
    setLoading(false);
    if (!res.ok) return setError(json.error ?? "Could not create goal");
    setOpen(false);
    router.refresh();
  }

  async function toggle(id: string, active: boolean) {
    await fetch(`/api/conversion-goals/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ active }),
    });
    router.refresh();
  }

  async function remove(id: string) {
    if (!confirm("Delete this conversion goal and its recorded conversions?")) return;
    await fetch(`/api/conversion-goals/${id}`, { method: "DELETE" });
    router.refresh();
  }

  return (
    <div>
      {goals.length === 0 ? (
        <p className="text-[13px] text-muted">No conversion goals yet. Create one to measure sign-ups, purchases or custom events.</p>
      ) : (
        <div className="space-y-2">
          {goals.map((g) => (
            <div key={g.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-surface-2 px-3 py-2.5">
              <div>
                <div className="text-[13px] font-medium">{g.name} <span className="text-muted">· {g.kind.replace(/_/g, " ")}</span></div>
                <div className="mt-0.5 font-mono text-[11px] text-muted">event: {g.eventName} · key: {g.apiKey.slice(0, 10)}… · {g.count} conversion(s)</div>
              </div>
              <div className="flex items-center gap-2">
                <button className="btn h-7 px-2 text-[11px]" onClick={() => toggle(g.id, !g.active)}>
                  {g.active ? "Disable" : "Enable"}
                </button>
                <button className="btn btn-danger h-7 px-2 text-[11px]" onClick={() => remove(g.id)}>
                  <Trash2 className="size-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
      {!open ? (
        <button className="btn mt-3" onClick={() => setOpen(true)}>New conversion goal</button>
      ) : (
        <form onSubmit={submit} className="mt-3 grid gap-3 rounded-lg border border-line bg-surface-2 p-4 sm:grid-cols-2">
          <div>
            <label className="label">Goal name</label>
            <input name="name" className="input" required placeholder="Demo request" />
          </div>
          <div>
            <label className="label">Event name (fired by your site)</label>
            <input name="eventName" className="input" required placeholder="demo_request" />
          </div>
          <div>
            <label className="label">Type</label>
            <select name="kind" className="input">
              {kinds.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div className="col-span-2">
              <label className="label">Default value</label>
              <input name="value" type="number" step="0.01" min="0" defaultValue="0" className="input" />
            </div>
            <div>
              <label className="label">Currency</label>
              <input name="currency" className="input" maxLength={3} defaultValue="USD" />
            </div>
          </div>
          {error ? <div className="sm:col-span-2 rounded-lg border border-rose/40 bg-rose/10 px-3 py-2 text-[12px] text-rose">{error}</div> : null}
          <div className="flex gap-2 sm:col-span-2">
            <button type="submit" className="btn btn-primary" disabled={loading}>
              {loading ? <Loader2 className="size-4 animate-spin" /> : null} Create goal
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>Cancel</button>
          </div>
        </form>
      )}
    </div>
  );
}
