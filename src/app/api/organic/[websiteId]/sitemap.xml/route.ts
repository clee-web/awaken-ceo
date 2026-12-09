import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getOrgContext } from "@/lib/auth";
import { fail, handle } from "@/lib/http";
import { sitemapXml } from "@/lib/organic/plan";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctxPromise: RouteContext<"/api/organic/[websiteId]/sitemap.xml">) {
  const { params } = ctxPromise;
  return handle(async () => {
    const ctx = await getOrgContext();
    if (!ctx) return fail("Unauthorized", 401);
    const { websiteId } = await params;

    const website = await db.website.findFirst({ where: { id: websiteId, organizationId: ctx.organization.id } });
    if (!website) return fail("Website not found", 404);

    const snapshot = await db.organicSnapshot.findFirst({ where: { websiteId }, orderBy: { createdAt: "desc" } });
    if (!snapshot) return fail("Run a research crawl first — the sitemap is generated from crawled pages.", 404);

    let urls: string[] = [];
    try {
      const stored = JSON.parse(snapshot.discovery) as { sitemapUrls?: string[] };
      urls = stored.sitemapUrls ?? [];
    } catch {
      urls = [];
    }
    if (urls.length === 0) return fail("No indexable HTTPS pages were found in the latest crawl.", 404);

    const xml = sitemapXml(urls, snapshot.createdAt.toISOString().slice(0, 10));
    return new NextResponse(xml, {
      headers: {
        "content-type": "application/xml; charset=utf-8",
        "content-disposition": `inline; filename="sitemap-${website.id}.xml"`,
      },
    });
  });
}
