"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, Clipboard, ExternalLink, Loader2, Play, Sparkles } from "lucide-react";
import {
  contentBriefs,
  discoveryActions,
  referralLinks,
  socialDrafts,
  type ContentBrief,
  type OrganicAnalysis,
} from "@/lib/organic/plan";

function Copy({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="btn btn-ghost h-7 shrink-0 px-2 text-[11px]"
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
      <Clipboard className="size-3.5" /> {copied ? "Copied" : "Copy"}
    </button>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="card mb-4">
      <div className="card-head">
        <div>
          <div className="card-title">{title}</div>
          {hint ? <p className="mt-0.5 text-[11px] text-muted">{hint}</p> : null}
        </div>
      </div>
      <div className="px-5 py-4">{children}</div>
    </div>
  );
}

function briefText(b: ContentBrief): string {
  return [
    `Target query: ${b.query}`,
    `Suggested title (≤60): ${b.title}`,
    `Meta description (≤160): ${b.metaDescription}`,
    `H1: ${b.h1}`,
    `Slug: /${b.slug}`,
    `Target length: ~${b.targetWords} words`,
    "",
    "Outline:",
    ...b.outline.map((h, i) => `${i + 1}. ${h}`),
    "",
    "FAQs:",
    ...b.faqs.map((f) => `- ${f}`),
    b.internalLinkFrom.length ? `\nLink to it from: ${b.internalLinkFrom.map((l) => l.url).join(", ")}` : "",
    "",
    "Note: fill the outline with verifiable facts — no invented statistics, prices or rankings.",
  ].join("\n");
}

export default function OrganicStudio({
  website,
  analysis,
  snapshotAt,
  referralCampaignId,
}: {
  website: { id: string; name: string; url: string };
  analysis: OrganicAnalysis | null;
  snapshotAt: string | null;
  referralCampaignId: string | null;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [queryInput, setQueryInput] = useState("");
  const [briefs, setBriefs] = useState<ContentBrief[] | null>(null);
  const [selectedPage, setSelectedPage] = useState("");
  const [partners, setPartners] = useState("local-directory\ncommunity-group\npartner-org");
  const [project, setProject] = useState<{ partner: string; url: string }[] | null>(null);

  const campaignTag = referralCampaignId ? `referral-${referralCampaignId}` : "referral-organic";

  const goodPages = useMemo(
    () => (analysis?.pages ?? []).filter((p) => p.statusCode > 0 && p.statusCode < 400),
    [analysis]
  );
  const drafts = useMemo(() => {
    const page = goodPages.find((p) => p.url === selectedPage) ?? goodPages[0];
    return page ? socialDrafts(page, website.name, "organic-social") : [];
  }, [goodPages, selectedPage, website.name]);

  async function runCrawl() {
    setBusy(true);
    setError(null);
    const res = await fetch(`/api/organic/${website.id}/crawl`, { method: "POST" });
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    setBusy(false);
    if (!res.ok) return setError(json.error ?? "Could not run the research crawl");
    setBriefs(null);
    router.refresh();
  }

  function generateBriefs() {
    const queries = queryInput.split("\n").map((q) => q.trim()).filter(Boolean);
    if (queries.length === 0 || !analysis) return;
    setBriefs(contentBriefs(queries, analysis.pages));
  }

  const sitemapPath = `/api/organic/${website.id}/sitemap.xml`;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <button className="btn btn-primary" onClick={runCrawl} disabled={busy}>
          {busy ? <Loader2 className="size-4 animate-spin" /> : <Play className="size-4" />}
          {analysis ? "Re-run research crawl" : "Run research crawl"}
        </button>
        {snapshotAt ? <span className="text-[11px] text-muted">Last crawl {new Date(snapshotAt).toLocaleString()}</span> : null}
      </div>
      {error ? <div className="mb-4 rounded-lg border border-rose/40 bg-rose/10 px-3 py-2 text-[12px] text-rose">{error}</div> : null}

      {!analysis ? (
        <div className="card px-6 py-10 text-center">
          <div className="text-sm font-medium text-ink">No research crawl yet</div>
          <p className="mx-auto mt-1 max-w-md text-[13px] text-muted">
            The crawl fetches up to 12 pages, respects robots.txt and blocks private addresses. It produces crawl facts only — no scores, rankings
            or traffic estimates are invented.
          </p>
        </div>
      ) : (
        <>
          <Section title="Search engine discovery" hint="What crawlers can find on the site right now, from this crawl.">
            <div className="grid gap-2 md:grid-cols-2">
              {discoveryActions(analysis.discovery).map((a) => (
                <div key={a.label} className="flex items-start gap-2 rounded-lg border border-line bg-surface-2/40 px-3 py-2">
                  {a.done ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-green" /> : <AlertCircle className="mt-0.5 size-4 shrink-0 text-amber" />}
                  <div>
                    <div className="text-[12px] font-medium text-ink">{a.label}</div>
                    <div className="text-[11px] text-muted">{a.detail}</div>
                  </div>
                </div>
              ))}
            </div>
            {analysis.discovery.errors.length > 0 ? (
              <div className="mt-3 text-[11px] text-amber">
                {analysis.discovery.errors.slice(0, 5).map((e) => (
                  <div key={e}>• {e}</div>
                ))}
              </div>
            ) : null}
            {analysis.discovery.jsShell ? (
              <div className="mt-3 rounded-lg border border-amber/40 bg-amber/10 px-3 py-2 text-[12px] text-amber">
                Most pages return an almost empty HTML shell. Google can render JavaScript, but social previews, many crawlers and link unfurls
                cannot — pre-render key pages (e.g. static HTML or SSR) before investing in content.
              </div>
            ) : null}
          </Section>

          <Section title="XML sitemap" hint="Generated from this crawl — only indexable HTTPS pages, no fabricated URLs.">
            <div className="flex flex-wrap items-center gap-2">
              <a href={sitemapPath} target="_blank" rel="noreferrer" className="btn btn-ghost">
                <ExternalLink className="size-4" /> Open sitemap.xml
              </a>
              <span className="text-[11px] text-muted">{analysis.sitemapUrls.length} URL(s)</span>
              <Copy value={sitemapPath} />
            </div>
            <p className="mt-2 text-[11px] text-muted">
              Upload the file to your site root as <code className="text-cyan">/sitemap.xml</code>, reference it in robots.txt, then submit it in
              Google Search Console and Bing Webmaster Tools (free, no ad account).
            </p>
          </Section>

          <Section title="Internal linking" hint="Pages with fewer than two internal links pointing to them, and where to add links.">
            {analysis.internalLinks.length === 0 ? (
              <p className="text-[12px] text-muted">Every crawled page already receives at least two internal links, or the crawl found no linkable pages.</p>
            ) : (
              <div className="space-y-2">
                {analysis.internalLinks.map((l) => (
                  <div key={l.target} className="rounded-lg border border-line bg-surface-2/40 px-3 py-2">
                    <div className="font-mono text-[11px] text-cyan">{l.target}</div>
                    <div className="mt-1 text-[12px] text-ink">Anchor: “{l.anchor}” · {l.inbound} inbound link(s)</div>
                    <div className="text-[11px] text-muted">Add a link from: {l.sources.join(", ")}</div>
                  </div>
                ))}
              </div>
            )}
            {analysis.orphans.length > 0 ? (
              <div className="mt-3">
                <div className="mb-1 text-[11px] font-medium uppercase tracking-wider text-muted">In the sitemap but never linked</div>
                {analysis.orphans.map((o) => (
                  <div key={o} className="font-mono text-[11px] text-amber">{o}</div>
                ))}
              </div>
            ) : null}
          </Section>

          <Section title="Content plan" hint="Enter the queries you want to win, one per line. Briefs are templates built from crawl facts — no invented search volume.">
            <textarea
              className="input h-24 w-full py-2 font-mono text-[12px]"
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              placeholder={"golden steps cbo kenya\nhow to support community based organization kenya"}
            />
            <div className="mt-2">
              <button className="btn btn-primary" onClick={generateBriefs} disabled={!queryInput.trim()}>
                <Sparkles className="size-4" /> Generate briefs
              </button>
            </div>
            {briefs ? (
              <div className="mt-3 space-y-3">
                {briefs.map((b) => (
                  <div key={b.query} className="rounded-lg border border-line bg-surface-2/40 px-3 py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-[13px] font-medium text-ink">{b.query}</div>
                        <div className="text-[11px]">
                          {b.covered ? (
                            <span className="text-green">Covered by {b.matchedUrl}</span>
                          ) : (
                            <span className="text-amber">Gap — no strong page yet{b.matchedUrl ? ` (weak match: ${b.matchedUrl})` : ""}</span>
                          )}
                        </div>
                      </div>
                      <Copy value={briefText(b)} />
                    </div>
                    <div className="mt-2 grid gap-1 text-[12px] text-muted">
                      <div><span className="text-ink">Title:</span> {b.title}</div>
                      <div><span className="text-ink">Meta:</span> {b.metaDescription}</div>
                      <div><span className="text-ink">H1:</span> {b.h1} · <span className="font-mono text-cyan">/{b.slug}</span> · ~{b.targetWords} words</div>
                      <div><span className="text-ink">Outline:</span> {b.outline.join(" · ")}</div>
                      <div><span className="text-ink">FAQs:</span> {b.faqs.join(" · ")}</div>
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
          </Section>

          <Section title="Organic social posts" hint="Draft posts with tracked links. Publish them yourself — no ad API involved. Every click is measured by your tracker.">
            {goodPages.length === 0 ? (
              <p className="text-[12px] text-muted">No fetchable pages were found to link to.</p>
            ) : (
              <>
                <select className="input mb-3 max-w-lg" value={selectedPage || goodPages[0].url} onChange={(e) => setSelectedPage(e.target.value)}>
                  {goodPages.map((p) => (
                    <option key={p.url} value={p.url}>
                      {p.title || p.h1 || p.url}
                    </option>
                  ))}
                </select>
                <div className="space-y-2">
                  {drafts.map((d) => (
                    <div key={d.network} className="rounded-lg border border-line bg-surface-2/40 px-3 py-2">
                      <div className="flex items-center justify-between">
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">{d.network}</div>
                        <Copy value={`${d.text}\n${d.url}`} />
                      </div>
                      <div className="mt-1 whitespace-pre-wrap text-[12px] text-ink">{d.text}</div>
                      <div className="mt-1 break-all font-mono text-[11px] text-cyan">{d.url}</div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </Section>

          <Section
            title="Referral links"
            hint={
              referralCampaignId
                ? "Tracked links per partner. Visits attribute to your referral campaign — zero media cost."
                : "Tracked links per partner. Create a referral campaign to group these visits under one campaign."
            }
          >
            <textarea className="input h-20 w-full py-2 font-mono text-[12px]" value={partners} onChange={(e) => setPartners(e.target.value)} />
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <button className="btn btn-primary" onClick={() => setProject(referralLinks(website.url, campaignTag, partners.split("\n")))}>
                Generate links
              </button>
              <span className="text-[11px] text-muted">
                Campaign tag: <code className="text-cyan">{campaignTag}</code>
              </span>
            </div>
            {project ? (
              <div className="mt-3 space-y-2">
                {project.map((p) => (
                  <div key={p.partner} className="flex items-center gap-2 rounded-lg border border-line bg-surface-2/40 px-3 py-2">
                    <div className="w-32 shrink-0 text-[12px] text-ink">{p.partner}</div>
                    <div className="flex-1 break-all font-mono text-[11px] text-cyan">{p.url}</div>
                    <Copy value={p.url} />
                  </div>
                ))}
              </div>
            ) : null}
            <p className="mt-2 text-[11px] text-muted">
              Share these with directories, community groups, partners and newsletters that genuinely serve your audience. Never buy links or
              post to spam networks — that can cause search penalties.
            </p>
          </Section>
        </>
      )}
    </div>
  );
}
