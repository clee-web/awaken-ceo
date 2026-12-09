"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Sparkles, Save, Copy } from "lucide-react";

const kinds = [
  { value: "content_brief", label: "Content brief", type: "brief" },
  { value: "blog_outline", label: "Blog outline", type: "brief" },
  { value: "blog_draft", label: "Blog draft", type: "blog" },
  { value: "meta_tags", label: "Meta title & description", type: "landing" },
  { value: "faq", label: "FAQ section", type: "blog" },
  { value: "ad_copy", label: "Ad copy", type: "landing" },
];

export default function ContentStudio({ websites, configured }: { websites: { id: string; name: string }[]; configured: boolean }) {
  const router = useRouter();
  const [websiteId, setWebsiteId] = useState(websites[0]?.id ?? "");
  const [kind, setKind] = useState("content_brief");
  const [prompt, setPrompt] = useState("");
  const [title, setTitle] = useState("");
  const [output, setOutput] = useState("");
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function generate() {
    if (!prompt.trim()) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    const res = await fetch("/api/ai/generate", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ websiteId: websiteId || null, kind, prompt, title: title || undefined }),
    });
    const json = (await res.json()) as { output?: string; error?: string };
    setBusy(false);
    if (!res.ok || !json.output) return setError(json.error ?? "Generation failed");
    setOutput(json.output);
    if (!title) setTitle(prompt.slice(0, 80));
  }

  async function save() {
    if (!output || !websiteId) return setError("Select a website to save this content.");
    setSaving(true);
    setError(null);
    const type = kinds.find((k) => k.value === kind)?.type ?? "brief";
    const res = await fetch("/api/content-projects", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ websiteId, title: title || prompt.slice(0, 80), contentType: type, body: output }),
    });
    const json = (await res.json()) as { error?: string };
    setSaving(false);
    if (!res.ok) return setError(json.error ?? "Could not save");
    setNotice("Saved to content projects. Approve it there before pushing to WordPress.");
    router.refresh();
  }

  return (
    <div>
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label className="label">Website context</label>
          <select className="input" value={websiteId} onChange={(e) => setWebsiteId(e.target.value)}>
            <option value="">No website</option>
            {websites.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
          </select>
        </div>
        <div>
          <label className="label">Deliverable</label>
          <select className="input" value={kind} onChange={(e) => setKind(e.target.value)}>
            {kinds.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
          </select>
        </div>
        <div>
          <label className="label">Project title (optional)</label>
          <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Auto from prompt" />
        </div>
      </div>
      <div className="mt-3">
        <label className="label">What should it cover?</label>
        <textarea className="input h-20 py-2" value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="e.g. Landing page copy for a Nairobi SME bookkeeping service, focused on pricing objections" />
      </div>
      <div className="mt-3 flex items-center gap-2">
        <button className="btn btn-primary" onClick={generate} disabled={busy || !configured || !prompt.trim()}>
          {busy ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />} Generate
        </button>
        {!configured ? <span className="text-[11px] text-amber">OpenAI is not configured.</span> : null}
        {notice ? <span className="text-[11px] text-green">{notice}</span> : null}
      </div>
      {error ? <div className="mt-2 rounded-lg border border-rose/40 bg-rose/10 px-3 py-2 text-[12px] text-rose">{error}</div> : null}

      {output ? (
        <div className="mt-4">
          <div className="mb-2 flex items-center justify-between">
            <label className="label mb-0">Output (editable — approved edits are what get pushed)</label>
            <div className="flex items-center gap-2">
              <button
                className="btn h-7 px-2 text-[11px]"
                onClick={() => navigator.clipboard.writeText(output)}
              >
                <Copy className="size-3.5" /> Copy
              </button>
              <button className="btn btn-blue h-7 px-2 text-[11px]" onClick={save} disabled={saving}>
                {saving ? <Loader2 className="size-3.5 animate-spin" /> : <Save className="size-3.5" />} Save project
              </button>
            </div>
          </div>
          <textarea className="input h-80 py-3 text-[12px] leading-relaxed" value={output} onChange={(e) => setOutput(e.target.value)} />
        </div>
      ) : null}
    </div>
  );
}
