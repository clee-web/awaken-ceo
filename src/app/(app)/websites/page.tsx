import Link from "next/link";
import { ArrowUpRight, Globe2 } from "lucide-react";
import { requireOrg } from "@/lib/auth";
import { db } from "@/lib/db";
import { Empty, PageHeader, Badge, Card } from "@/components/ui";
import { timeAgo } from "@/lib/format";
import AddWebsite from "@/components/websites/add-website";

export default async function WebsitesPage() {
  const ctx = await requireOrg();
  const websites = await db.website.findMany({
    where: { organizationId: ctx.organization.id },
    include: {
      trackingSite: { include: { _count: { select: { events: true } } } },
      _count: { select: { audits: true, campaigns: true } },
      audits: { where: { status: "completed" }, include: { score: true }, orderBy: { completedAt: "desc" }, take: 1 },
    },
    orderBy: { createdAt: "desc" },
  });

  return (
    <div>
      <PageHeader
        title="Websites"
        subtitle="Every project is verified before it can be audited or tracked. Verification proves you control the site."
        actions={<AddWebsite />}
      />
      {websites.length === 0 ? (
        <Empty
          title="No websites yet"
          body="Add your first website, verify ownership with a meta tag, then install the Awaken tracker to start measuring real visitors."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {websites.map((w) => {
            const latest = w.audits[0];
            return (
              <Link key={w.id} href={`/websites/${w.id}`} className="card group p-5 transition-colors hover:border-purple/40">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="flex size-9 items-center justify-center rounded-lg bg-purple/15">
                      <Globe2 className="size-4 text-purple" />
                    </div>
                    <div>
                      <div className="text-[14px] font-semibold">{w.name}</div>
                      <div className="text-[11px] text-muted">{w.url.replace(/^https?:\/\//, "")}</div>
                    </div>
                  </div>
                  <Badge status={w.status} />
                </div>
                <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-lg border border-line/70 bg-surface-2 px-2 py-2">
                    <div className="text-[15px] font-semibold">{latest?.score?.overall ?? "—"}</div>
                    <div className="text-[10px] uppercase tracking-wider text-muted">SEO score</div>
                  </div>
                  <div className="rounded-lg border border-line/70 bg-surface-2 px-2 py-2">
                    <div className="text-[15px] font-semibold">{w.trackingSite?._count.events ?? 0}</div>
                    <div className="text-[10px] uppercase tracking-wider text-muted">Events</div>
                  </div>
                  <div className="rounded-lg border border-line/70 bg-surface-2 px-2 py-2">
                    <div className="text-[15px] font-semibold">{w._count.campaigns}</div>
                    <div className="text-[10px] uppercase tracking-wider text-muted">Campaigns</div>
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between text-[11px] text-muted">
                  <span>
                    {latest?.completedAt ? `Audited ${timeAgo(latest.completedAt)}` : `${w._count.audits} audit(s)`}
                  </span>
                  <span className="flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                    Manage <ArrowUpRight className="size-3" />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
