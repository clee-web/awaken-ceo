import Link from "next/link";
import { requireOrg } from "@/lib/auth";
import { db } from "@/lib/db";
import { getPlanForOrg } from "@/lib/limits";
import { Card, Empty, PageHeader } from "@/components/ui";
import KeywordResearch from "@/components/keywords/research";
import { KeywordActions, TrackKeywordForm } from "@/components/keywords/tracked";
import { dataForSeoConfigured } from "@/lib/integrations/keywords";
import { timeAgo } from "@/lib/format";

export default async function KeywordsPage() {
  const ctx = await requireOrg();
  const [websites, tracked, lists, plan] = await Promise.all([
    db.website.findMany({ where: { organizationId: ctx.organization.id }, select: { id: true, name: true } }),
    db.trackedKeyword.findMany({
      where: { organizationId: ctx.organization.id },
      include: { website: { select: { name: true } }, history: { orderBy: { checkedAt: "desc" }, take: 6 } },
      orderBy: { createdAt: "desc" },
    }),
    db.keywordList.findMany({
      where: { organizationId: ctx.organization.id },
      include: { _count: { select: { keywords: true } }, website: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      take: 10,
    }),
    getPlanForOrg(ctx.organization.id),
  ]);
  const serpConfigured = !!process.env.SERPAPI_KEY;

  return (
    <div>
      <PageHeader
        title="Keywords & rank tracking"
        subtitle="Research real search demand and monitor your Google positions through official APIs. No invented metrics, no Google scraping."
      />

      <Card className="mb-4">
        <div className="card-head">
          <span className="card-title">Tracked keywords</span>
          <span className="text-[11px] text-muted">{tracked.length} of {plan.maxTrackedKeywords} allowed</span>
        </div>
        <div className="p-5">
          {websites.length === 0 ? (
            <p className="text-[13px] text-muted">Add a website before tracking keywords. <Link href="/websites" className="text-cyan hover:underline">Add a website →</Link></p>
          ) : (
            <TrackKeywordForm websites={websites} />
          )}
          {!serpConfigured ? (
            <p className="mt-3 text-[11px] text-amber">SERPAPI_KEY is not set, so rank checks cannot run. Positions stay “pending” rather than being guessed.</p>
          ) : null}
        </div>
        {tracked.length === 0 ? (
          <Empty title="No tracked keywords yet" body="Add a keyword above. A rank check runs automatically in the background via SerpApi." />
        ) : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr><th>Keyword</th><th>Website</th><th>Market</th><th>Last position</th><th>Trend</th><th>Last check</th><th>Source</th><th></th></tr>
              </thead>
              <tbody>
                {tracked.map((k) => {
                  const latest = k.history[0];
                  const prev = k.history[1];
                  const delta = latest?.position && prev?.position ? prev.position - latest.position : null;
                  return (
                    <tr key={k.id}>
                      <td className="font-medium">{k.phrase}</td>
                      <td className="text-muted">{k.website.name}</td>
                      <td className="text-muted">{k.country} · {k.device}{k.location ? ` · ${k.location}` : ""}</td>
                      <td>
                        {latest ? (latest.position === null ? <span className="text-muted">Not in top 100</span> : <span className="font-semibold">#{latest.position}</span>) : <span className="text-muted">pending</span>}
                      </td>
                      <td>
                        {delta === null ? <span className="text-muted">—</span> : delta > 0 ? <span className="text-green">▲ {delta}</span> : delta < 0 ? <span className="text-rose">▼ {Math.abs(delta)}</span> : <span className="text-muted">—</span>}
                      </td>
                      <td className="text-muted">{latest ? timeAgo(latest.checkedAt) : "—"}</td>
                      <td className="text-[11px] text-muted">{k.source === "unset" ? "—" : k.source}</td>
                      <td><KeywordActions keywordId={k.id} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <div className="card-head"><span className="card-title">Keyword research</span><span className="text-[11px] text-muted">DataForSEO</span></div>
          <div className="p-5">
            <KeywordResearch websites={websites} configured={dataForSeoConfigured()} />
          </div>
        </Card>

        <Card>
          <div className="card-head"><span className="card-title">Saved lists</span></div>
          <div className="p-5">
            {lists.length === 0 ? (
              <p className="text-[12px] text-muted">Research keywords and save them as a list. Lists are stored with the source provider data.</p>
            ) : (
              <ul className="space-y-2">
                {lists.map((l) => (
                  <li key={l.id} className="rounded-lg border border-line bg-surface-2 px-3 py-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[12px] font-medium">{l.name}</span>
                      <span className="text-[11px] text-muted">{l._count.keywords}</span>
                    </div>
                    <div className="text-[10px] text-muted">{l.website?.name ?? "No website"} · {timeAgo(l.createdAt)}</div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
