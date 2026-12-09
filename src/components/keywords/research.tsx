"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Search } from "lucide-react";

type Idea = {
  phrase: string;
  volume: number | null;
  cpcCents: number | null;
  competition: number | null;
  difficulty: number | null;
  intent: string | null;
};

const countries = ["US", "GB", "KE", "NG", "ZA", "IN", "DE", "FR", "CA", "AU", "AE"];

export default function KeywordResearch({ websites, configured }: { websites: { id: string; name: string }[]; configured: boolean }) {
  const router = useRouter();
  const [seed, setSeed] = useState("");
  const [country, setCountry] = useState("US");
  const [ideas, setIdeas] = useState<Idea[] | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [listName, setListName] = useState("");
  const [websiteId, setWebsiteId] = useState(websites[0]?.id ?? "");
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  async function research(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSavedMsg(null);
    const res = await fetch("/api/keywords/research", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ seed, country, limit: 50 }),
    });
    const json = (await res.json()) as { ideas?: Idea[]; error?: string };
    setLoading(false);
    if (!res.ok || !json.ideas) return setError(json.error ?? "Research failed");
    setIdeas(json.ideas);
    setSelected(new Set(json.ideas.map((_, i) => i)));
    if (!listName) setListName(`${seed} (${country})`);
  }

  async function saveList() {
    if (!ideas) return;
    const items = ideas.filter((_, i) => selected.has(i));
    if (items.length === 0) return setError("Select at least one keyword to save.");
    setSaving(true);
    setError(null);
    const res = await fetch("/api/keyword-lists", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        websiteId: websiteId || null,
        name: listName || seed,
        items: items.map((i) => ({ ...i, provider: "dataforseo" })),
      }),
    });
    const json = (await res.json()) as { error?: string; list?: { _count?: { keywords: number } } };
    setSaving(false);
    if (!res.ok) return setError(json.error ?? "Could not save the list");
    setSavedMsg(`Saved ${items.length} keyword(s) to “${listName}”.`);
    router.refresh();
  }

  function toggle(i: number) {
    const next = new Set(selected);
    if (next.has(i)) next.delete(i);
    else next.add(i);
    setSelected(next);
  }

  return (
    <div>
      <form onSubmit={research} className="flex flex-wrap items-end gap-2">
        <div className="min-w-[220px] flex-1">
          <label className="label">Seed keyword</label>
          <input className="input" value={seed} onChange={(e) => setSeed(e.target.value)} placeholder="project management software nairobi" required minLength={2} />
        </div>
        <div>
          <label className="label">Country</label>
          <select className="input w-28" value={country} onChange={(e) => setCountry(e.target.value)}>
            {countries.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <button className="btn btn-primary" type="submit" disabled={loading || !configured}>
          {loading ? <Loader2 className="size-4 animate-spin" /> : <Search className="size-4" />} Research
        </button>
      </form>
      {!configured ? (
        <p className="mt-2 text-[11px] text-amber">
          Keyword provider is not configured. Set DATAFORSEO_LOGIN and DATAFORSEO_PASSWORD to fetch real volume, CPC and competition. Values are never estimated.
        </p>
      ) : null}
      {error ? <div className="mt-2 rounded-lg border border-rose/40 bg-rose/10 px-3 py-2 text-[12px] text-rose">{error}</div> : null}
      {savedMsg ? <div className="mt-2 rounded-lg border border-green/40 bg-green/10 px-3 py-2 text-[12px] text-green">{savedMsg}</div> : null}

      {ideas ? (
        <div className="mt-4">
          <div className="mb-2 flex flex-wrap items-end justify-between gap-2">
            <div className="flex flex-wrap items-end gap-2">
              <div>
                <label className="label">List name</label>
                <input className="input h-8 w-56 text-[12px]" value={listName} onChange={(e) => setListName(e.target.value)} />
              </div>
              <div>
                <label className="label">Attach to website</label>
                <select className="input h-8 w-40 text-[12px]" value={websiteId} onChange={(e) => setWebsiteId(e.target.value)}>
                  <option value="">No website</option>
                  {websites.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                </select>
              </div>
              <button className="btn btn-blue h-8 px-3 text-[11px]" onClick={saveList} disabled={saving}>
                {saving ? <Loader2 className="size-3.5 animate-spin" /> : null} Save {selected.size} selected
              </button>
            </div>
            <span className="text-[11px] text-muted">{ideas.length} ideas from DataForSEO</span>
          </div>
          <div className="max-h-[420px] overflow-auto rounded-lg border border-line">
            <table className="table">
              <thead className="sticky top-0 bg-surface">
                <tr>
                  <th className="w-8"></th><th>Keyword</th><th>Volume</th><th>CPC</th><th>Competition</th><th>Difficulty</th><th>Intent</th>
                </tr>
              </thead>
              <tbody>
                {ideas.map((i, idx) => (
                  <tr key={`${i.phrase}-${idx}`}>
                    <td><input type="checkbox" checked={selected.has(idx)} onChange={() => toggle(idx)} /></td>
                    <td>{i.phrase}</td>
                    <td>{i.volume === null ? "—" : i.volume.toLocaleString()}</td>
                    <td>{i.cpcCents === null ? "—" : `$${(i.cpcCents / 100).toFixed(2)}`}</td>
                    <td>{i.competition === null ? "—" : i.competition.toFixed(2)}</td>
                    <td>{i.difficulty === null ? "—" : i.difficulty}</td>
                    <td className="text-muted">{i.intent ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-1 text-[10px] text-muted">“—” means the provider did not return that metric. Awaken never invents volumes, CPC or difficulty.</p>
        </div>
      ) : null}
    </div>
  );
}
