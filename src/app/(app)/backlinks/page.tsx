import Link from "next/link";
import { requireOrg } from "@/lib/auth";
import { db } from "@/lib/db";
import { dataForSeoConfigured } from "@/lib/integrations/keywords";
import { Badge, Card, Empty, PageHeader } from "@/components/ui";
import BacklinkSync from "@/components/backlinks/sync";
import { shortDate } from "@/lib/format";

export default async function BacklinksPage({ searchParams }: PageProps<"/backlinks">) {
  const ctx = await requireOrg();
  const sp = await searchParams;
  const websites = await db.website.findMany({ where: { organizationId: ctx.organization.id }, select: { id: true, name: true, url: true } });
  const selectedId = typeof sp.website === "string" && websites.some((w) => w.id === sp.website) ? sp.website : websites[0]?.id;
  const selected = websites.find((w) => w.id === selectedId);

  const backlinks = selected
    ? await db.backlink.findMany({ where: { websiteId: selected.id }, orderBy: [{ lost: "asc" }, { firstSeen: "desc" }], take: 100 })
    : [];
  const active = backlinks.filter((b) => !b.lost);
  const domains = new Set(active.map((b) => { try { return new URL(b.sourceUrl).hostname; } catch { return b.sourceUrl; } }));
  const avgDr = active.length > 0 ? Math.round(active.reduce((a, b) => a + (b.domainRating ?? 0), 0) / active.length) : null;
  const nofollowShare = active.length > 0 ? Math.round((active.filter((b) => b.nofollow).length / active.length) * 100) : null;
  const configured = dataForSeoConfigured();

  return (
    <div>
      <PageHeader
        title="Backlinks"
        subtitle="Backlink records come from DataForSEO. Lost links are detected on every sync — nothing is estimated."
        actions={selected ? <BacklinkSync websiteId={selected.id} configured={configured} /> : undefined}
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        {websites.map((w) => (
          <Link key={w.id} href={`/backlinks?website=${w.id}`} className={`rounded-lg px-2.5 py-1 text-[12px] ${selectedId === w.id ? "bg-white/5 text-ink" : "text-muted hover:text-ink"}`}>
            {w.name}
          </Link>
        ))}
      </div>

      {!configured ? (
        <div className="mb-4 rounded-lg border border-amber/40 bg-amber/10 px-4 py-2.5 text-[12px] text-amber">
          DataForSEO is not configured. Set DATAFORSEO_LOGIN and DATAFORSEO_PASSWORD to sync real backlinks. The platform will not fabricate link data.
        </div>
      ) : null}

      {!selected ? (
        <Empty title="No websites yet" body="Add a website to see its backlink profile." action={<Link href="/websites" className="btn btn-primary">Add a website</Link>} />
      ) : (
        <>
          <div className="mb-4 grid gap-4 sm:grid-cols-4">
            <div className="card px-5 py-4"><div className="text-[11px] uppercase tracking-wider text-muted">Live backlinks</div><div className="mt-1 text-2xl font-semibold">{active.length}</div></div>
            <div className="card px-5 py-4"><div className="text-[11px] uppercase tracking-wider text-muted">Referring domains</div><div className="mt-1 text-2xl font-semibold">{domains.size}</div></div>
            <div className="card px-5 py-4"><div className="text-[11px] uppercase tracking-wider text-muted">Average DR</div><div className="mt-1 text-2xl font-semibold">{avgDr ?? "—"}</div></div>
            <div className="card px-5 py-4"><div className="text-[11px] uppercase tracking-wider text-muted">Nofollow share</div><div className="mt-1 text-2xl font-semibold">{nofollowShare === null ? "—" : `${nofollowShare}%`}</div></div>
          </div>

          <Card>
            <div className="card-head">
              <span className="card-title">Link records</span>
              <span className="text-[11px] text-muted">{selected.url.replace(/^https?:\/\//, "")}</span>
            </div>
            {backlinks.length === 0 ? (
              <div className="p-5">
                <Empty
                  title="No backlinks recorded"
                  body={configured ? "Run a sync to import real backlink records from DataForSEO." : "Configure DataForSEO, then run a sync."}
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="table">
                  <thead>
                    <tr><th>Source</th><th>Target</th><th>DR</th><th>Anchor</th><th>Type</th><th>First seen</th><th>Last seen</th><th>State</th></tr>
                  </thead>
                  <tbody>
                    {backlinks.map((b) => (
                      <tr key={b.id}>
                        <td className="max-w-[260px] truncate"><a href={b.sourceUrl} target="_blank" rel="noreferrer" className="hover:text-cyan" title={b.sourceUrl}>{b.sourceUrl.replace(/^https?:\/\//, "")}</a></td>
                        <td className="max-w-[180px] truncate text-muted" title={b.targetUrl}>{b.targetUrl.replace(/^https?:\/\//, "")}</td>
                        <td>{b.domainRating ?? "—"}</td>
                        <td className="max-w-[140px] truncate text-muted">{b.anchorText ?? "—"}</td>
                        <td className="text-muted">{b.nofollow ? "nofollow" : "dofollow"}</td>
                        <td className="text-muted">{shortDate(b.firstSeen)}</td>
                        <td className="text-muted">{shortDate(b.lastSeen)}</td>
                        <td><Badge status={b.lost ? "ignored" : "active"} label={b.lost ? "lost" : "live"} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
