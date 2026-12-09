import "server-only";
import { db } from "../db";
import { crawlSite } from "./crawler";
import { analyzeCrawl, SCORE_WEIGHTS } from "./analyze";
import { fetchPageSpeed, pagespeedConfigured } from "../integrations/pagespeed";

export async function runAudit(auditId: string): Promise<{ pages: number; issues: number; overall: number }> {
  const audit = await db.seoAudit.findUnique({
    where: { id: auditId },
    include: { website: true },
  });
  if (!audit) throw new Error("Audit not found");
  if (!audit.website.url) throw new Error("Website has no URL configured");

  await db.seoAudit.update({ where: { id: auditId }, data: { status: "crawling", startedAt: new Date(), error: null } });
  try {
    const crawl = await crawlSite(audit.website.url, { maxPages: 25, maxDepth: 4 });

    await db.auditPage.deleteMany({ where: { auditId } });
    for (const p of crawl.pages) {
      await db.auditPage.create({
        data: {
          auditId,
          url: p.url,
          statusCode: p.statusCode,
          contentType: p.contentType,
          title: p.title,
          metaDescription: p.metaDescription,
          h1: p.h1,
          h1Count: p.h1Count,
          h2Count: p.h2Count,
          wordCount: p.wordCount,
          canonical: p.canonical,
          robotsMeta: p.robotsMeta,
          viewport: p.viewport,
          imagesMissingAlt: p.imagesMissingAlt,
          internalLinks: p.internalLinks,
          externalLinks: p.externalLinks,
          brokenLinks: JSON.stringify(p.brokenLinks),
          structuredData: p.structuredData,
          ogTitle: p.ogTitle,
          hreflang: JSON.stringify(p.hreflang),
          loadMs: p.loadMs,
          crawlDepth: p.crawlDepth,
          contentHash: p.contentHash,
        },
      });
    }

    await db.seoAudit.update({ where: { id: auditId }, data: { status: "analyzing", pagesCrawled: crawl.pages.length } });
    const { issues, scores } = analyzeCrawl(crawl);

    let performance: number | null = null;
    if (pagespeedConfigured()) {
      try {
        const ps = await fetchPageSpeed(crawl.finalUrl);
        if (ps) {
          performance = ps.performance;
          const vitals: string[] = [];
          if (ps.lcpMs !== null && ps.lcpMs > 2500) vitals.push(`LCP ${(ps.lcpMs / 1000).toFixed(2)}s (target ≤2.5s)`);
          if (ps.cls !== null && ps.cls > 0.1) vitals.push(`CLS ${ps.cls.toFixed(3)} (target ≤0.1)`);
          if (ps.inpMs !== null && ps.inpMs > 200) vitals.push(`INP ${Math.round(ps.inpMs)}ms (target ≤200ms)`);
          if (vitals.length > 0 || ps.performance < 50) {
            issues.push({
              pageUrl: crawl.finalUrl,
              category: "performance",
              severity: "high",
              code: "poor_vitals",
              title: "Core Web Vitals need attention",
              detail: `PageSpeed performance score ${ps.performance}/100. ${vitals.join("; ") || "Performance score below 50."}`,
            });
          }
          const withPerf = Math.round(
            scores.technical * 0.35 + scores.onpage * 0.35 + scores.content * 0.15 + ps.performance * 0.15
          );
          scores.overall = withPerf;
          scores.breakdown.performance = ps.performance;
          scores.breakdown.pagespeed_accessibility = ps.accessibility;
          scores.breakdown.pagespeed_best_practices = ps.bestPractices;
          scores.breakdown.pagespeed_seo = ps.seo;
        }
      } catch (err) {
        // Performance data is optional; record that it failed rather than inventing a score.
        scores.breakdown.pagespeed_error = 1;
        await db.apiLog.create({
          data: { provider: "pagespeed", method: "GET", path: "runPagespeed", status: 0, error: err instanceof Error ? err.message : "unknown" },
        });
      }
    }

    await db.seoIssue.deleteMany({ where: { auditId } });
    await db.seoIssue.createMany({
      data: issues.map((i) => ({
        auditId,
        pageUrl: i.pageUrl,
        category: i.category,
        severity: i.severity,
        code: i.code,
        title: i.title,
        detail: i.detail,
      })),
    });

    await db.seoScore.upsert({
      where: { auditId },
      create: {
        auditId,
        overall: scores.overall,
        technical: scores.technical,
        onpage: scores.onpage,
        content: scores.content,
        performance,
        breakdown: JSON.stringify(scores.breakdown),
      },
      update: {
        overall: scores.overall,
        technical: scores.technical,
        onpage: scores.onpage,
        content: scores.content,
        performance,
        breakdown: JSON.stringify(scores.breakdown),
      },
    });

    await db.seoAudit.update({
      where: { id: auditId },
      data: { status: "completed", completedAt: new Date(), error: null },
    });

    return { pages: crawl.pages.length, issues: issues.length, overall: scores.overall };
  } catch (err) {
    await db.seoAudit.update({
      where: { id: auditId },
      data: { status: "failed", error: err instanceof Error ? err.message : "Crawl failed", completedAt: new Date() },
    });
    throw err;
  }
}

export { SCORE_WEIGHTS };
