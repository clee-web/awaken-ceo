"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Clipboard, Loader2, XCircle } from "lucide-react";

export function CopyButton({ value, label = "Copy" }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="btn btn-ghost h-7 px-2 text-[11px]"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        } catch {
          setCopied(false);
        }
      }}
    >
      <Clipboard className="size-3.5" /> {copied ? "Copied" : label}
    </button>
  );
}

export function VerifyWebsite({ websiteId }: { websiteId: string }) {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "loading" | "verified" | "failed">("idle");
  const [error, setError] = useState<string | null>(null);
  const [checks, setChecks] = useState<{ method: string; ok: boolean; detail: string }[]>([]);

  async function verify() {
    setState("loading");
    setError(null);
    const res = await fetch(`/api/websites/${websiteId}/verify`, { method: "POST" });
    const json = (await res.json()) as { verified?: boolean; error?: string; checks?: { method: string; ok: boolean; detail: string }[] };
    if (!res.ok) {
      setState("failed");
      setError(json.error ?? "Verification failed");
      return;
    }
    setChecks(json.checks ?? []);
    setState(json.verified ? "verified" : "failed");
    if (json.verified) router.refresh();
  }

  return (
    <div>
      <div className="flex items-center gap-2">
        <button className="btn btn-blue" onClick={verify} disabled={state === "loading"}>
          {state === "loading" ? <Loader2 className="size-4 animate-spin" /> : null}
          Check verification
        </button>
        {state === "verified" ? <span className="flex items-center gap-1 text-[12px] text-green"><CheckCircle2 className="size-4" /> Verified</span> : null}
        {state === "failed" && !error ? <span className="flex items-center gap-1 text-[12px] text-amber"><XCircle className="size-4" /> Not verified yet</span> : null}
      </div>
      {error ? <div className="mt-3 rounded-lg border border-rose/40 bg-rose/10 px-3 py-2 text-[12px] text-rose">{error}</div> : null}
      {checks.length > 0 ? (
        <ul className="mt-3 space-y-1.5">
          {checks.map((c) => (
            <li key={c.method} className={`text-[12px] ${c.ok ? "text-green" : "text-muted"}`}>
              {c.ok ? "✓" : "✗"} {c.detail}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
