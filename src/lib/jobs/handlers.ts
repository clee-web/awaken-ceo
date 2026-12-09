import "server-only";
import { db } from "../db";
import type { Job } from "@prisma/client";
import { runAudit } from "../seo/audit-runner";
import { syncCampaign } from "../campaigns/runner";
import { rankCheck, fetchBacklinks } from "../integrations/keywords";
import { generateReport } from "../reports/generate";
import { recordUsage } from "../limits";

type Handler = (job: Job, payload: Record<string, unknown>) => Promise<unknown>;

const handlers: Record<string, Handler> = {
  crawl_audit: async (_job, payload) => {
    const auditId = String(payload.auditId ?? "");
    if (!auditId) throw new Error("Missing auditId");
    const result = await runAudit(auditId);
    const audit = await db.seoAudit.findUnique({ where: { id: auditId }, select: { organizationId: true } });
    if (audit) await recordUsage(audit.organizationId, "audit");
    return result;
  },

  campaign_sync: async (_job, payload) => {
    const campaignId = String(payload.campaignId ?? "");
    if (!campaignId) throw new Error("Missing campaignId");
    return syncCampaign(campaignId);
  },

  rank_check: async (_job, payload) => {
    const keywordId = String(payload.keywordId ?? "");
    if (!keywordId) throw new Error("Missing keywordId");
    const keyword = await db.trackedKeyword.findUnique({ where: { id: keywordId }, include: { website: true } });
    if (!keyword) throw new Error("Keyword not found");
    const domain = new URL(keyword.website.url).hostname;
    const result = await rankCheck(keyword.phrase, domain, { country: keyword.country, location: keyword.location ?? undefined, device: keyword.device });
    await db.rankingHistory.create({
      data: {
        keywordId,
        position: result.position,
        url: result.url,
        features: JSON.stringify(result.features),
        source: "serpapi",
      },
    });
    await db.trackedKeyword.update({ where: { id: keywordId }, data: { source: "serpapi" } });
    return { position: result.position, url: result.url };
  },

  report_generate: async (_job, payload) => {
    const reportId = String(payload.reportId ?? "");
    if (!reportId) throw new Error("Missing reportId");
    return generateReport(reportId);
  },

  backlink_sync: async (_job, payload) => {
    const websiteId = String(payload.websiteId ?? "");
    if (!websiteId) throw new Error("Missing websiteId");
    const website = await db.website.findUnique({ where: { id: websiteId } });
    if (!website) throw new Error("Website not found");
    const domain = new URL(website.url).hostname;
    const rows = await fetchBacklinks(domain);
    const existing = await db.backlink.findMany({ where: { websiteId } });
    const key = (s: string, t: string) => `${s}|${t}`;
    const seen = new Set(rows.map((r) => key(r.sourceUrl, r.targetUrl)));
    for (const r of rows) {
      await db.backlink.upsert({
        where: { websiteId_sourceUrl_targetUrl: { websiteId, sourceUrl: r.sourceUrl, targetUrl: r.targetUrl } },
        create: {
          organizationId: website.organizationId,
          websiteId,
          sourceUrl: r.sourceUrl,
          targetUrl: r.targetUrl,
          domainRating: r.domainRating,
          anchorText: r.anchorText,
          nofollow: r.nofollow,
          provider: "dataforseo",
          lost: false,
        },
        update: { lastSeen: new Date(), lost: false, anchorText: r.anchorText, domainRating: r.domainRating },
      });
    }
    for (const b of existing) {
      if (!seen.has(key(b.sourceUrl, b.targetUrl))) {
        await db.backlink.update({ where: { id: b.id }, data: { lost: true } });
      }
    }
    await db.providerSyncHistory.create({ data: { provider: "dataforseo", entity: "backlinks", entityId: websiteId, status: "success", detail: `${rows.length} backlinks` } });
    return { count: rows.length };
  },

  subscription_check: async () => {
    const overdue = await db.subscription.findMany({
      where: { status: "active", currentPeriodEnd: { lt: new Date(Date.now() - 3 * 86400_000) }, provider: "manual" },
    });
    for (const sub of overdue) {
      await db.subscription.update({ where: { id: sub.id }, data: { status: "past_due" } });
      await db.notification.create({
        data: { organizationId: sub.organizationId, title: "Subscription past due", body: "Your manual subscription is past due. Please update billing.", level: "warning" },
      });
    }
    return { checked: overdue.length };
  },

  keyword_refresh: async () => ({ skipped: true, reason: "Keyword refresh runs on demand from the research screen." }),
};

export async function runJob(job: Job): Promise<unknown> {
  const handler = handlers[job.type];
  if (!handler) throw new Error(`No handler registered for job type ${job.type}`);
  const payload = job.payload ? (JSON.parse(job.payload) as Record<string, unknown>) : {};
  return handler(job, payload);
}
