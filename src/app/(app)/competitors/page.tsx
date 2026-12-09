import Link from "next/link";
import { requireOrg } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, Empty, PageHeader } from "@/components/ui";
import { AddCompetitor, DeleteCompetitor } from "@/components/competitors/competitors";
import { timeAgo } from "@/lib/format";

type Snapshot = {
  status?: number;
  title?: string | null;
  metaDescription?: string | null;
  h1?: string | null;
  h2Count?: number;
  wordCount?: number;
  imagesMissingAlt?: number;
  structuredData?: boolean;
  loadMs?: number;
};

export default async function CompetitorsPage() {
  const ctx = await requireOrg();
  const [websites, competitors] = await Promise.all([
    db.website.findMany({ where: { organizationId: ctx.organization.id }, select: { id: true, name: true } }),
    db.competitor.findMany({
      where: { organizationId: ctx.organization.id },
      include: { website: { select: { name: true } } },
      orderBy: { fetchedAt: "desc" },
    }),
  ]);

  return (
    <div>
      <PageHeader
        title="Competitors"
        subtitle="Measured homepage snapshots of competitor sites: titles, headings, content depth and load time. Paid-traffic or authority estimates are not shown unless a data provider supplies them."
      />

      <Card className="mb-4">
        <div className="card-head"><span className="card-title">Analyse a competitor</span></div>
        <div className="p-5">
          {websites.length === 0 ? (
            <p className="text-[13px] text-muted">Add your website first. <Link href="/websites" className="text-cyan hover:underline">Add a website →</Link></p>
          ) : (
            <AddCompetitor websites={websites} />
          )}
          <p className="mt-2 text-[11px] text-muted">
            The crawler fetches only the public homepage, respects robots.txt, and blocks private network targets. Re-analysing an existing domain refreshes its snapshot.
          </p>
        </div>
      </Card>

      {competitors.length === 0 ? (
        <Empty title="No competitors analysed yet" body="Enter a competitor domain above to capture a real, measured homepage snapshot." />
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {competitors.map((c) => {
            let snap: Snapshot = {};
            try {
              snap = JSON.parse(c.data) as Snapshot;
            } catch {
              snap = {};
            }
            return (
              <Card key={c.id} className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <a href={`https://${c.domain}`} target="_blank" rel="noreferrer" className="text-[13px] font-medium hover:text-cyan">{c.domain}</a>
                    <div className="text-[10px] text-muted">{c.website.name} · {c.fetchedAt ? `analysed ${timeAgo(c.fetchedAt)}` : "not analysed"}</div>
                  </div>
                  <DeleteCompetitor competitorId={c.id} />
                </div>
                <div className="mt-3 space-y-1.5 text-[11px]">
                  <div className="truncate"><span className="text-muted">Title:</span> {snap.title ?? "—"}</div>
                  <div className="truncate"><span className="text-muted">H1:</span> {snap.h1 ?? "—"}</div>
                  <div className="flex justify-between"><span className="text-muted">Words on homepage</span><span>{snap.wordCount ?? "—"}</span></div>
                  <div className="flex justify-between"><span className="text-muted">H2 sections</span><span>{snap.h2Count ?? "—"}</span></div>
                  <div className="flex justify-between"><span className="text-muted">Images missing alt</span><span>{snap.imagesMissingAlt ?? "—"}</span></div>
                  <div className="flex justify-between"><span className="text-muted">Structured data</span><span>{snap.structuredData === undefined ? "—" : snap.structuredData ? "yes" : "no"}</span></div>
                  <div className="flex justify-between"><span className="text-muted">Homepage load</span><span>{snap.loadMs ? `${snap.loadMs}ms` : "—"}</span></div>
                </div>
                {snap.metaDescription ? <p className="mt-2 line-clamp-2 text-[10px] leading-relaxed text-muted">{snap.metaDescription}</p> : null}
              </Card>
            );
          })}
        </div>
      )}

      <div className="mt-4 rounded-lg border border-line bg-surface-2 px-4 py-3 text-[11px] leading-relaxed text-muted">
        Traffic, keyword overlap and domain-authority comparisons require a licensed third-party dataset. Awaken does not estimate or fabricate those numbers; connect a data provider before such metrics appear.
      </div>
    </div>
  );
}
