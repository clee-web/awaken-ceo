import Link from "next/link";
import { requireOrg } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, Empty, PageHeader } from "@/components/ui";
import OrganicStudio from "@/components/organic/studio";
import type { DiscoverySummary, InternalLinkIdea, OrganicAnalysis, OrganicPage, QuickWin } from "@/lib/organic/plan";

type StoredDiscovery = Partial<DiscoverySummary> & {
  quickWins?: QuickWin[];
  orphans?: string[];
  internalLinks?: InternalLinkIdea[];
  sitemapUrls?: string[];
};

export default async function OrganicPageView({ searchParams }: PageProps<"/organic">) {
  const ctx = await requireOrg();
  const sp = await searchParams;
  const siteParam = typeof sp.site === "string" ? sp.site : undefined;

  const websites = await db.website.findMany({
    where: { organizationId: ctx.organization.id },
    select: { id: true, name: true, url: true },
    orderBy: { createdAt: "asc" },
  });
  const website = websites.find((w) => w.id === siteParam) ?? websites[0] ?? null;

  let analysis: OrganicAnalysis | null = null;
  let snapshotAt: string | null = null;
  let referralCampaignId: string | null = null;

  if (website) {
    const [snapshot, referral] = await Promise.all([
      db.organicSnapshot.findFirst({ where: { websiteId: website.id }, orderBy: { createdAt: "desc" } }),
      db.campaign.findFirst({
        where: { websiteId: website.id, organizationId: ctx.organization.id, channel: "referral", status: "active" },
        orderBy: { createdAt: "desc" },
        select: { id: true },
      }),
    ]);
    referralCampaignId = referral?.id ?? null;
    if (snapshot) {
      try {
        const pages = JSON.parse(snapshot.pages) as OrganicPage[];
        const stored = JSON.parse(snapshot.discovery) as StoredDiscovery;
        analysis = {
          discovery: {
            finalUrl: stored.finalUrl ?? website.url,
            https: Boolean(stored.https),
            robotsStatus: stored.robotsStatus ?? 0,
            sitemapFound: Boolean(stored.sitemapFound),
            sitemapIndex: Boolean(stored.sitemapIndex),
            sitemapUrlCount: stored.sitemapUrlCount ?? 0,
            redirectHops: stored.redirectHops ?? 1,
            errors: stored.errors ?? [],
            pagesCrawled: stored.pagesCrawled ?? pages.length,
            jsShell: Boolean(stored.jsShell),
          },
          pages,
          quickWins: stored.quickWins ?? [],
          orphans: stored.orphans ?? [],
          internalLinks: stored.internalLinks ?? [],
          sitemapUrls: stored.sitemapUrls ?? [],
        };
        snapshotAt = snapshot.createdAt.toISOString();
      } catch {
        analysis = null;
      }
    }
  }

  return (
    <div>
      <PageHeader
        title="Organic growth"
        subtitle="Genuine organic traffic without advertising APIs: discovery fixes, generated sitemaps, internal linking, content briefs, social drafts and partner links — all measured by your own tracker."
      />

      {!website ? (
        <Empty
          title="Add a website first"
          body="Organic research runs against a site in your workspace. Add one to get started."
          action={
            <Link href="/websites" className="btn btn-primary">
              Add a website
            </Link>
          }
        />
      ) : (
        <>
          {websites.length > 1 ? (
            <div className="mb-4 flex flex-wrap gap-2">
              {websites.map((w) => (
                <Link
                  key={w.id}
                  href={`/organic?site=${w.id}`}
                  className={`badge ${w.id === website.id ? "border-purple/50 bg-purple/15 text-ink" : "text-muted hover:text-ink"}`}
                >
                  {w.name}
                </Link>
              ))}
            </div>
          ) : null}

          <Card className="mb-4 px-5 py-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-sm font-semibold text-ink">{website.name}</div>
                <div className="font-mono text-[11px] text-muted">{website.url}</div>
              </div>
              <div className="text-[11px] text-muted">No third-party APIs · crawler respects robots.txt · SSRF-safe</div>
            </div>
          </Card>

          <OrganicStudio
            website={website}
            analysis={analysis}
            snapshotAt={snapshotAt}
            referralCampaignId={referralCampaignId}
          />
        </>
      )}
    </div>
  );
}
