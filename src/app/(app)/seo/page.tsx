import Link from "next/link";
import { requireOrg } from "@/lib/auth";
import { db } from "@/lib/db";
import { getPlanForOrg } from "@/lib/limits";
import { Badge, Card, Empty, PageHeader } from "@/components/ui";
import RunAudit from "@/components/seo/run-audit";
import { timeAgo } from "@/lib/format";

export default async function SeoPage({ searchParams }: PageProps<"/seo">) {
  const ctx = await requireOrg();
  const sp = await searchParams;
  const websiteFilter = typeof sp.website === "string" ? sp.website : undefined;

  const [websites, plan] = await Promise.all([
    db.website.findMany({
      where: { organizationId: ctx.organization.id },
      select: { id: true, name: true, status: true },
      orderBy: { createdAt: "asc" },
    }),
    getPlanForOrg(ctx.organization.id),
  ]);

  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);

  const [audits, auditsThisMonth] = await Promise.all([
    db.seoAudit.findMany({
      where: {
        organizationId: ctx.organization.id,
        ...(websiteFilter ? { websiteId: websiteFilter } : {}),
      },
      include: {
        website: { select: { id: true, name: true } },
        score: true,
        _count: { select: { issues: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    db.seoAudit.count({ where: { organizationId: ctx.organization.id, createdAt: { gte: monthStart } } }),
  ]);

  return (
    <div>
      <PageHeader
        title="SEO audits"
        subtitle="Crawl your website, score technical, on-page and content health from real measurements, and track issues to resolution."
      />

      {websites.length === 0 ? (
        <Empty
          title="Add a website first"
          body="Audits crawl a website you own and verify. Add a website and verify ownership to get started."
          action={<Link href="/websites" className="btn btn-primary">Add a website</Link>}
        />
      ) : (
        <>
          <Card className="mb-4">
            <div className="card-head">
              <span className="card-title">New audit</span>
              <span className="text-[11px] text-muted">
                {auditsThisMonth} of {plan.maxAuditsPerMonth} audits used this month
              </span>
            </div>
            <div className="p-5">
              <RunAudit websites={websites} defaultWebsiteId={websiteFilter} />
            </div>
          </Card>

          <Card>
            <div className="card-head">
              <span className="card-title">Audit history</span>
              <div className="flex items-center gap-2 text-[11px]">
                <Link href="/seo" className={`rounded px-2 py-1 ${!websiteFilter ? "bg-white/5 text-ink" : "text-muted hover:text-ink"}`}>All websites</Link>
                {websites.map((w) => (
                  <Link key={w.id} href={`/seo?website=${w.id}`} className={`rounded px-2 py-1 ${websiteFilter === w.id ? "bg-white/5 text-ink" : "text-muted hover:text-ink"}`}>
                    {w.name}
                  </Link>
                ))}
              </div>
            </div>
            {audits.length === 0 ? (
              <div className="p-5">
                <Empty title="No audits yet" body="Run your first audit above. Results appear here with scores, issues and page-level data." />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="table">
                  <thead>
                    <tr><th>Website</th><th>Started</th><th>Status</th><th>Pages</th><th>Overall</th><th>Issues</th><th>Finished</th></tr>
                  </thead>
                  <tbody>
                    {audits.map((a) => (
                      <tr key={a.id}>
                        <td><Link className="hover:text-cyan" href={`/seo/${a.id}`}>{a.website.name}</Link></td>
                        <td className="text-muted">{timeAgo(a.createdAt)}</td>
                        <td><Badge status={a.status} /></td>
                        <td>{a.pagesCrawled || "—"}</td>
                        <td className="font-medium">{a.score?.overall ?? "—"}</td>
                        <td>{a.status === "completed" ? a._count.issues : "—"}</td>
                        <td className="text-muted">{a.completedAt ? timeAgo(a.completedAt) : "—"}</td>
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
