"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus } from "lucide-react";

export default function AddWebsite() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const form = new FormData(e.currentTarget);
    const res = await fetch("/api/websites", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: form.get("name"), url: form.get("url") }),
    });
    const json = (await res.json()) as { error?: string; website?: { id: string } };
    setLoading(false);
    if (!res.ok) {
      setError(json.error ?? "Could not add website");
      return;
    }
    setOpen(false);
    router.push(`/websites/${json.website?.id}`);
    router.refresh();
  }

  if (!open) {
    return (
      <button className="btn btn-primary" onClick={() => setOpen(true)}>
        <Plus className="size-4" /> Add website
      </button>
    );
  }

  return (
    <div className="card w-full max-w-md p-5">
      <div className="mb-3 text-sm font-semibold">Add a website</div>
      <form onSubmit={submit} className="space-y-3">
        <div>
          <label className="label" htmlFor="site-name">Name</label>
          <input id="site-name" name="name" className="input" required placeholder="Acme Store" />
        </div>
        <div>
          <label className="label" htmlFor="site-url">Website URL</label>
          <input id="site-url" name="url" className="input" required placeholder="https://example.com" />
          <p className="mt-1 text-[11px] text-muted">Ownership must be verified before audits run.</p>
        </div>
        {error ? <div className="rounded-lg border border-rose/40 bg-rose/10 px-3 py-2 text-[12px] text-rose">{error}</div> : null}
        <div className="flex gap-2">
          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? <Loader2 className="size-4 animate-spin" /> : null} Add website
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>Cancel</button>
        </div>
      </form>
    </div>
  );
}
