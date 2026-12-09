"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, FileText, Loader2 } from "lucide-react";

export default function WordPressPanel({ websiteId, connected }: { websiteId: string; connected: boolean }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [draftLink, setDraftLink] = useState<string | null>(null);

  async function connect(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const form = new FormData(e.currentTarget);
    const res = await fetch(`/api/websites/${websiteId}/integrations/wordpress/connect`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ username: form.get("username"), appPassword: form.get("appPassword") }),
    });
    const json = (await res.json()) as { error?: string };
    setLoading(false);
    if (!res.ok) return setError(json.error ?? "Connection failed");
    router.refresh();
  }

  async function createDraft(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setDraftLink(null);
    const form = new FormData(e.currentTarget);
    const res = await fetch(`/api/websites/${websiteId}/wordpress/posts`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: form.get("title"), content: form.get("content") }),
    });
    const json = (await res.json()) as { error?: string; post?: { link: string | null } };
    setLoading(false);
    if (!res.ok) return setError(json.error ?? "Draft creation failed");
    setDraftLink(json.post?.link ?? null);
    router.refresh();
  }

  if (!connected) {
    return (
      <form onSubmit={connect} className="grid gap-3 sm:grid-cols-2">
        <p className="text-[12px] leading-relaxed text-muted sm:col-span-2">
          Create an Application Password in WordPress (Users → Profile → Application Passwords) and connect read/write access.
          The password is encrypted at rest and can be invalidated from WordPress at any time.
        </p>
        <div>
          <label className="label">WordPress username</label>
          <input name="username" className="input" required placeholder="editor" />
        </div>
        <div>
          <label className="label">Application password</label>
          <input name="appPassword" type="password" className="input" required placeholder="xxxx xxxx xxxx xxxx" />
        </div>
        {error ? <div className="sm:col-span-2 rounded-lg border border-rose/40 bg-rose/10 px-3 py-2 text-[12px] text-rose">{error}</div> : null}
        <div className="sm:col-span-2">
          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? <Loader2 className="size-4 animate-spin" /> : null} Connect WordPress
          </button>
        </div>
      </form>
    );
  }

  return (
    <div>
      <div className="mb-3 flex items-center gap-1.5 text-[12px] text-green"><CheckCircle2 className="size-4" /> WordPress connected — drafts require your explicit action</div>
      <form onSubmit={createDraft} className="space-y-3">
        <div>
          <label className="label">Draft title</label>
          <input name="title" className="input" required placeholder="New blog post title" />
        </div>
        <div>
          <label className="label">Draft content (HTML)</label>
          <textarea name="content" className="input h-28 py-2" required placeholder="<p>…</p>" />
        </div>
        {error ? <div className="rounded-lg border border-rose/40 bg-rose/10 px-3 py-2 text-[12px] text-rose">{error}</div> : null}
        {draftLink ? (
          <div className="rounded-lg border border-green/40 bg-green/10 px-3 py-2 text-[12px] text-green">
            Draft created. {draftLink ? <a className="underline" href={draftLink} target="_blank" rel="noreferrer">Open in WordPress</a> : null}
          </div>
        ) : null}
        <button type="submit" className="btn btn-blue" disabled={loading}>
          {loading ? <Loader2 className="size-4 animate-spin" /> : <FileText className="size-4" />} Create draft post
        </button>
      </form>
    </div>
  );
}
