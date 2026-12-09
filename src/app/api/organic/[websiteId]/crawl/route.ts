import { db } from "@/lib/db";
import { getOrgContext } from "@/lib/auth";
import { fail, handle, ok } from "@/lib/http";
import { crawlSite } from "@/lib/seo/crawler";
import { buildAnalysis } from "@/lib/organic/plan";
import { logActivity } from "@/lib/activity";

export async function POST(_req: Request, ctxPromise: RouteContext<"/api/organic/[websiteId]/crawl">) {
  const { params } = ctxPromise;
  return handle(async () => {
    const ctx = await getOrgContext();
    if (!ctx) return fail("Unauthorized", 401);
    if (!["owner", "admin", "member"].includes(ctx.role)) return fail("You do not have permission to run research crawls.", 403);
    const { websiteId } = await params;

    const website = await db.website.findFirst({ where: { id: websiteId, organizationId: ctx.organization.id } });
    if (!website) return fail("Website not found", 404);

    const recent = await db.organicSnapshot.findFirst({
      where: { websiteId, createdAt: { gte: new Date(Date.now() - 30_000) } },
    });
    if (recent) return fail("A research crawl ran moments ago. Wait a few seconds before running another.", 429);

    // Research crawl: same SSRF-safe fetcher and robots handling as audits, but no
    // score is produced — findings are crawl facts only.
    const crawl = await crawlSite(website.url, { maxPages: 12, maxDepth: 3, checkBrokenLinks: false });
    const analysis = buildAnalysis(crawl);

    const snapshot = await db.organicSnapshot.create({
      data: {
        websiteId,
        crawlUrl: crawl.finalUrl,
        pages: JSON.stringify(analysis.pages),
        discovery: JSON.stringify({
          ...analysis.discovery,
          quickWins: analysis.quickWins,
          orphans: analysis.orphans,
          internalLinks: analysis.internalLinks,
          sitemapUrls: analysis.sitemapUrls,
        }),
      },
    });

    const stale = await db.organicSnapshot.findMany({
      where: { websiteId },
      orderBy: { createdAt: "desc" },
      skip: 10,
      select: { id: true },
    });
    if (stale.length > 0) {
      await db.organicSnapshot.deleteMany({ where: { id: { in: stale.map((s) => s.id) } } });
    }

    await logActivity(ctx.organization.id, ctx.user.id, "organic.crawled", `${website.name}: ${crawl.pages.length} page(s) crawled`);
    return ok({ snapshotId: snapshot.id, analysis });
  });
}
