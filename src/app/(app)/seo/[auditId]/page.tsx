import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { requireOrg } from "@/lib/auth";
import { db } from "@/lib/db";
import { Badge, Card, ScoreBar, ScoreRing } from "@/components/ui";
import { SCORE_WEIGHTS } from "@/lib/seo/analyze";
import LiveRefresh from "@/components/seo/live-refresh";
import IssueStatus from "@/components/seo/issue-status";
import RunAudit from "@/components/seo/run-audit";
import { severityTone, shortDate, timeAgo } from "@/lib/format";

const severityRank: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3 };
const categories = ["technical", "onpage", "content", "performance"] as const;

export default async function AuditDetail({ params, searchParams }: PageProps<"/seo/[auditId]">) {
  const ctx = await requireOrg();
  const { auditId } = await params;
  const sp = await searchParams;
  const cat = typeof sp.cat === "string" && categories.includes(sp.cat as (typeof categories)[number]) ? sp.cat : "all";

  const audit = await db.seoAudit.findFirst({
    where: { id: auditId, organizationId: ctx.organization.id },
    include: {
      website: true,
      score: true,
      issues: true,
      pages: { orderBy: [{ crawlDepth: "asc" }, { url: "asc" }] },
    },
  });
  if (!audit) notFound();

  const previous = await db.seoAudit.findFirst({
    where: { websiteId: audit.websiteId, status: "completed", createdAt: { lt: audit.createdAt } },
    include: { score: true, issues: { select: { code: true, pageUrl: true } } },
    orderBy: { createdAt: "desc" },
  });

  const active = ["queued", "crawling", "analyzing"].includes(audit.status);
  const issues = [...audit.issues].sort((a, b) => (severityRank[a.severity] ?? 9) - (severityRank[b.severity] ?? 9));
  const counts = { critical: 0, high: 0, medium: 0, low: 0 } as Record<string, number>;
  const catCounts: Record<string, number> = { technical: 0, onpage: 0, content: 0, performance: 0 };
  const statusCounts: Record<string, number> = { open: 0, in_progress: 0, resolved: 0, ignored: 0 };
  for (const i of issues) {
    counts[i.severity] = (counts[i.severity] ?? 0) + 1;
    catCounts[i.category] = (catCounts[i.category] ?? 0) + 1;
    statusCounts[i.status] = (statusCounts[i.status] ?? 0) + 1;
  }
  const visible = cat === "all" ? issues : issues.filter((i) => i.category === cat);

  const breakdown = audit.score ? (JSON.parse(audit.score.breakdown) as Record<string, number>) : null;
  const psError = breakdown?.pagespeed_error === 1;

  let compare: null | {
    previousId: string;
    previousDate: Date;
    deltas: { overall: number; technical: number; onpage: number; content: number };
    newIssues: { code: string; pageUrl: string | null }[];
    fixedIssues: { code: string; pageUrl: string | null }[];
  } = null;
  if (previous?.score && audit.score) {
    const key = (i: { code: string; pageUrl: string | null }) => `${i.code}|${i.pageUrl ?? ""}`;
    const prevSet = new Set(previous.issues.map(key));
    const curSet = new Set(audit.issues.map((i) => key(i)));
    compare = {
      previousId: previous.id,
      previousDate: previous.createdAt,
      deltas: {
        overall: audit.score.overall - previous.score.overall,
        technical: audit.score.technical - previous.score.technical,
        onpage: audit.score.onpage - previous.score.onpage,
        content: audit.score.content - previous.score.content,
      },
      newIssues: audit.issues.filter((i) => !prevSet.has(key(i))).map((i) => ({ code: i.code, pageUrl: i.pageUrl })),
      fixedIssues: previous.issues.filter((i) => !curSet.has(key(i))),
    };
  }

  // Deductions actually applied to this score (same rule weights as the engine).
  const perRule: Record<string, number> = {};
  for (const i of issues) perRule[i.code] = (perRule[i.code] ?? 0) + 1;
  const deductions = Object.entries(perRule)
    .flatMap(([code, count]) => {
      const rule = SCORE_WEIGHTS[code];
      if (!rule) return [];
      return [{ code, category: rule.category as string, count, deduction: Math.min(count * rule.weight, rule.cap) }];
    })
    .sort((a, b) => b.deduction - a.deduction);

  const fmtDelta = (n: number) => (n > 0 ? `+${n}` : `${n}`);

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <Link href={`/seo?website=${audit.websiteId}`} className="inline-flex items-center gap-1.5 text-[12px] text-muted hover:text-ink">
          <ArrowLeft className="size-3.5" /> SEO audits
        </Link>
        <a href={audit.website.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[12px] text-muted hover:text-ink">
          {audit.website.url.replace(/^https?:\/\//, "")} <ExternalLink className="size-3" />
        </a>
      </div>

      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Audit · {audit.website.name}</h1>
          <p className="mt-1 text-[13px] text-muted">
            Started {shortDate(audit.createdAt)} {audit.completedAt ? `· finished ${timeAgo(audit.completedAt)}` : ""}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge status={audit.status} />
          <Link href={`/seo?website=${audit.websiteId}`} className="btn">Run another audit</Link>
        </div>
      </div>

      <LiveRefresh active={active} />

      {active ? (
        <Card>
          <div className="flex flex-col items-center gap-3 px-6 py-16 text-center">
            <div className="text-sm font-medium">Audit {audit.status}…</div>
            <p className="max-w-md text-[13px] text-muted">
              The crawler is fetching your pages within robots.txt rules and rate limits. This page refreshes automatically.
            </p>
            <div className="h-1 w-56 overflow-hidden rounded-full bg-line">
              <div className="h-full w-1/3 animate-pulse rounded-full bg-blue" />
            </div>
          </div>
        </Card>
      ) : audit.status === "failed" ? (
        <Card>
          <div className="p-6">
            <div className="text-sm font-medium text-rose">Audit failed</div>
            <p className="mt-1 text-[13px] text-muted">{audit.error ?? "The crawl did not complete."}</p>
            <div className="mt-4">
              <RunAudit websites={[{ id: audit.website.id, name: audit.website.name, status: audit.website.status }]} />
            </div>
          </div>
        </Card>
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
            <Card className="flex flex-col items-center justify-center gap-2 p-6">
              <ScoreRing value={audit.score?.overall ?? null} label="overall" />
              <p className="mt-1 max-w-[220px] text-center text-[11px] leading-relaxed text-muted">
                Deterministic score from {audit.pages.length} crawled page(s) and {issues.length} finding(s). No PageSpeed data is invented.
              </p>
            </Card>
            <Card>
              <div className="card-head"><span className="card-title">Category scores</span></div>
              <div className="grid gap-4 p-5 sm:grid-cols-2">
                <ScoreBar label="Technical" value={audit.score?.technical ?? null} />
                <ScoreBar label="On-page" value={audit.score?.onpage ?? null} />
                <ScoreBar label="Content" value={audit.score?.content ?? null} />
                <div>
                  <ScoreBar label="Performance (PageSpeed)" value={audit.score?.performance ?? null} />
                  <p className="mt-1 text-[10px] text-muted">
                    {psError
                      ? "PageSpeed call failed for this audit — performance is excluded, not guessed."
                      : audit.score?.performance === null
                        ? "PageSpeed is not configured; its weight is redistributed to the other categories."
                        : "Measured with the PageSpeed Insights API."}
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-4 gap-2 border-t border-line px-5 py-3 text-center text-[11px]">
                <div><div className="text-[15px] font-semibold text-rose">{counts.critical}</div><div className="text-muted">critical</div></div>
                <div><div className="text-[15px] font-semibold text-amber">{counts.high}</div><div className="text-muted">high</div></div>
                <div><div className="text-[15px] font-semibold text-cyan">{counts.medium}</div><div className="text-muted">medium</div></div>
                <div><div className="text-[15px] font-semibold">{counts.low}</div><div className="text-muted">low</div></div>
              </div>
            </Card>
          </div>

          <div className="mt-4 grid gap-4 xl:grid-cols-2">
            <Card>
              <div className="card-head"><span className="card-title">How this score was calculated</span></div>
              <div className="max-h-72 overflow-auto p-5">
                <table className="table">
                  <thead><tr><th>Rule</th><th>Category</th><th>Hits</th><th>Deduction</th></tr></thead>
                  <tbody>
                    {deductions.map((d) => (
                      <tr key={d.code}>
                        <td className="font-mono text-[11px]">{d.code}</td>
                        <td className="text-muted">{d.category}</td>
                        <td>{d.count}</td>
                        <td className="text-rose">−{d.deduction}</td>
                      </tr>
                    ))}
                    {deductions.length === 0 ? <tr><td colSpan={4} className="text-muted">No deductions — every checked rule passed.</td></tr> : null}
                  </tbody>
                </table>
                <p className="mt-3 text-[11px] leading-relaxed text-muted">
                  Each rule deducts a documented weight per hit, capped per rule. Overall = technical·35% + on-page·35% + content·15% +
                  performance·15% (redistributed when performance was not measured). Scores are capped at 0–100.
                </p>
              </div>
            </Card>

            <Card>
              <div className="card-head">
                <span className="card-title">Compare with previous audit</span>
                {compare ? <Link href={`/seo/${compare.previousId}`} className="text-[11px] text-cyan hover:underline">{shortDate(compare.previousDate)}</Link> : null}
              </div>
              <div className="p-5">
                {compare ? (
                  <div>
                    <div className="grid grid-cols-4 gap-2 text-center text-[11px]">
                      {[
                        { label: "Overall", delta: compare.deltas.overall },
                        { label: "Technical", delta: compare.deltas.technical },
                        { label: "On-page", delta: compare.deltas.onpage },
                        { label: "Content", delta: compare.deltas.content },
                      ].map((d) => (
                        <div key={d.label} className="rounded-lg border border-line bg-surface-2 py-2">
                          <div className={`text-[16px] font-semibold ${d.delta > 0 ? "text-green" : d.delta < 0 ? "text-rose" : "text-muted"}`}>{fmtDelta(d.delta)}</div>
                          <div className="text-muted">{d.label}</div>
                        </div>
                      ))}
                    </div>
                    <div className="mt-4 space-y-1 text-[12px]">
                      <div className="flex items-center justify-between"><span className="text-muted">New findings</span><span className="text-rose">{compare.newIssues.length}</span></div>
                      <div className="flex items-center justify-between"><span className="text-muted">No longer present</span><span className="text-green">{compare.fixedIssues.length}</span></div>
                    </div>
                    {compare.newIssues.length > 0 ? (
                      <p className="mt-3 text-[11px] text-muted">
                        New: {[...new Set(compare.newIssues.map((i) => i.code))].slice(0, 6).join(", ")}
                        {compare.newIssues.length > 6 ? "…" : ""}
                      </p>
                    ) : null}
                    {compare.fixedIssues.length > 0 ? (
                      <p className="mt-1 text-[11px] text-muted">
                        Cleared: {[...new Set(compare.fixedIssues.map((i) => i.code))].slice(0, 6).join(", ")}
                        {compare.fixedIssues.length > 6 ? "…" : ""}
                      </p>
                    ) : null}
                  </div>
                ) : (
                  <p className="text-[13px] text-muted">No earlier completed audit for this website. The next audit will be compared against this one.</p>
                )}
              </div>
            </Card>
          </div>

          <Card className="mt-4">
            <div className="card-head">
              <span className="card-title">Issues ({issues.length})</span>
              <div className="flex flex-wrap items-center gap-1 text-[11px]">
                <Link href={`/seo/${audit.id}`} className={`rounded px-2 py-1 ${cat === "all" ? "bg-white/5 text-ink" : "text-muted hover:text-ink"}`}>All</Link>
                {categories.map((c) => (
                  <Link key={c} href={`/seo/${audit.id}?cat=${c}`} className={`rounded px-2 py-1 ${cat === c ? "bg-white/5 text-ink" : "text-muted hover:text-ink"}`}>
                    {c} ({catCounts[c]})
                  </Link>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 border-b border-line px-5 py-2 text-[11px] text-muted">
              <span>Open: {statusCounts.open}</span>
              <span>In progress: {statusCounts.in_progress}</span>
              <span>Resolved: {statusCounts.resolved}</span>
              <span>Ignored: {statusCounts.ignored}</span>
            </div>
            {visible.length === 0 ? (
              <p className="p-5 text-[13px] text-muted">No findings in this category.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="table">
                  <thead>
                    <tr><th>Severity</th><th>Issue</th><th>Page</th><th>Status</th></tr>
                  </thead>
                  <tbody>
                    {visible.map((i) => (
                      <tr key={i.id}>
                        <td><span className={`text-[11px] font-medium uppercase ${severityTone(i.severity)}`}>{i.severity}</span></td>
                        <td>
                          <div className="text-[12px] font-medium">{i.title}</div>
                          <div className="mt-0.5 max-w-xl text-[11px] text-muted">{i.detail}</div>
                        </td>
                        <td className="max-w-[220px] truncate text-[11px] text-muted" title={i.pageUrl ?? ""}>
                          {i.pageUrl ? i.pageUrl.replace(/^https?:\/\//, "") : "site-wide"}
                        </td>
                        <td><IssueStatus auditId={audit.id} issueId={i.id} status={i.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card className="mt-4">
            <div className="card-head"><span className="card-title">Crawled pages ({audit.pages.length})</span></div>
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr><th>URL</th><th>Status</th><th>Title</th><th>Words</th><th>H1</th><th>Missing alt</th><th>Depth</th><th>Load</th></tr>
                </thead>
                <tbody>
                  {audit.pages.map((p) => (
                    <tr key={p.id}>
                      <td className="max-w-[280px] truncate"><a href={p.url} target="_blank" rel="noreferrer" className="hover:text-cyan" title={p.url}>{p.url.replace(/^https?:\/\//, "")}</a></td>
                      <td className={p.statusCode && p.statusCode >= 400 ? "text-rose" : p.statusCode ? "text-green" : "text-muted"}>{p.statusCode || "err"}</td>
                      <td className="max-w-[260px] truncate text-muted" title={p.title ?? ""}>{p.title ?? "—"}</td>
                      <td>{p.wordCount}</td>
                      <td className={p.h1Count === 1 ? "" : "text-amber"}>{p.h1Count}</td>
                      <td className={p.imagesMissingAlt > 0 ? "text-amber" : ""}>{p.imagesMissingAlt}</td>
                      <td className="text-muted">{p.crawlDepth}</td>
                      <td className="text-muted">{p.loadMs ? `${p.loadMs}ms` : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
