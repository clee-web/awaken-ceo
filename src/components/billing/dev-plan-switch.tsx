"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, FlaskConical } from "lucide-react";

export default function DevPlanSwitch({ current }: { current: string }) {
  const router = useRouter();
  const [plan, setPlan] = useState(current === "free" ? "starter" : current);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  async function activate() {
    setBusy(true);
    setNotice(null);
    const res = await fetch("/api/dev/plan", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ planCode: plan }),
    });
    const json = (await res.json()) as { error?: string; name?: string };
    setBusy(false);
    if (!res.ok) return setNotice({ kind: "err", text: json.error ?? "Could not switch plan" });
    setNotice({ kind: "ok", text: `Local plan set to ${json.name}. No payment was recorded.` });
    router.refresh();
  }

  return (
    <div className="mb-4 rounded-lg border border-dashed border-amber/50 bg-amber/5 px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-[12px] text-amber">
          <FlaskConical className="size-4" />
          <span className="font-medium">Development only</span>
          <span className="text-muted">Switch plans locally to test paid limits. No invoice, transaction or Stripe call is made, and this is disabled in production.</span>
        </div>
        <div className="flex items-center gap-2">
          <select className="input h-8 w-32 text-[12px]" value={plan} onChange={(e) => setPlan(e.target.value)}>
            {["free", "starter", "pro", "agency"].map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
          <button className="btn h-8 text-[12px]" onClick={activate} disabled={busy}>
            {busy ? <Loader2 className="size-3.5 animate-spin" /> : null} Activate for testing
          </button>
        </div>
      </div>
      {notice ? <p className={`mt-2 text-[11px] ${notice.kind === "ok" ? "text-green" : "text-rose"}`}>{notice.text}</p> : null}
    </div>
  );
}
