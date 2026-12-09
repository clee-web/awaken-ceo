import "server-only";
import { db } from "../db";

/** Builds a compact factual context about one website for the AI assistant. */
export async function buildWebsiteContext(organizationId: string, websiteId: string | null): Promise<string> {
  if (!websiteId) return "No website selected. Answer generally about SEO and traffic growth.";
  const website = await db.website.findFirst({
    where: { id: websiteId, organizationId },
  });
  if (!website) return "Selected website not found in this workspace.";

  const audit = await db.seoAudit.findFirst({
    where: { websiteId, status: "completed" },
    orderBy: { completedAt: "desc" },
    include: { score: true, issues: { where: { status: { not: "ignored" } }, take: 30, orderBy: { severity: "asc" } } },
  });
  const keywordCount = await db.trackedKeyword.count({ where: { websiteId } });
  const ranked = await db.trackedKeyword.findMany({
    where: { websiteId, enabled: true },
    include: { history: { orderBy: { checkedAt: "desc" }, take: 1 } },
    take: 15,
  });
  const since = new Date(Date.now() - 30 * 86400_000);
  const sessions = await db.trackingSession.aggregate({
    where: { site: { websiteId }, startedAt: { gte: since } },
    _count: { _all: true },
  });
  const campaigns = await db.campaign.findMany({
    where: { websiteId },
    include: { statistics: { where: { date: { gte: since } } }, budget: true },
    take: 10,
  });

  const lines: string[] = [];
  lines.push(`WEBSITE: ${website.name} (${website.url}) — verification status: ${website.status}`);
  if (audit?.score) {
    lines.push(
      `LATEST SEO AUDIT (${audit.completedAt?.toISOString().slice(0, 10) ?? "unknown date"}, ${audit.pagesCrawled} pages): overall ${audit.score.overall}/100; technical ${audit.score.technical}; on-page ${audit.score.onpage}; content ${audit.score.content}${audit.score.performance !== null ? `; performance ${audit.score.performance}` : "; performance not measured (PageSpeed API not configured)"}.`
    );
    const bySeverity = audit.issues.map((i) => `- [${i.severity}/${i.category}] ${i.title}${i.pageUrl ? ` @ ${i.pageUrl}` : ""}: ${i.detail}`);
    lines.push(`TOP OPEN SEO ISSUES:\n${bySeverity.slice(0, 20).join("\n") || "- none recorded"}`);
  } else {
    lines.push("LATEST SEO AUDIT: none completed yet.");
  }
  lines.push(`TRACKED KEYWORDS: ${keywordCount}. Recent positions:`);
  lines.push(
    ranked
      .map((k) => `- "${k.phrase}" (${k.country}): ${k.history[0]?.position ? `#${k.history[0].position}` : "not ranking / not checked"}`)
      .join("\n") || "- none"
  );
  lines.push(`TRAFFIC (last 30 days): ${sessions._count._all} sessions recorded by the Awaken tracker.`);
  if (campaigns.length > 0) {
    lines.push("CAMPAIGNS (last 30 days):");
    for (const c of campaigns) {
      const impressions = c.statistics.reduce((a, s) => a + s.impressions, 0);
      const clicks = c.statistics.reduce((a, s) => a + s.clicks, 0);
      const spend = (c.budget?.spentCents ?? 0) / 100;
      lines.push(`- ${c.name} [${c.channel}, ${c.status}]: ${impressions} impressions, ${clicks} clicks, spend ${c.currency} ${spend.toFixed(2)}`);
    }
  }
  return lines.join("\n");
}

export function systemPrompt(context: string): string {
  return `You are Awaken AI, the SEO and growth assistant inside the Awaken Traffic & SEO platform.
Use ONLY the factual workspace data below. Never invent metrics, rankings or audit findings.
If data is missing, say what needs to be connected or run first. Be concrete, prioritize by impact,
and explain the reasoning behind each recommendation. Format with short headings and bullet lists.

WORKSPACE DATA:
${context}`;
}
