import "server-only";
import { db } from "./db";

export type TrafficSummary = {
  days: number;
  series: { date: string; sessions: number; visitors: number; pageviews: number; conversions: number }[];
  totals: { sessions: number; visitors: number; pageviews: number; conversions: number; conversionValueCents: number };
  sources: { name: string; sessions: number }[];
  devices: { name: string; sessions: number }[];
  countries: { name: string; sessions: number }[];
  landingPages: { name: string; sessions: number }[];
};

export async function getTrafficSummary(organizationId: string, websiteId: string | null, days = 30): Promise<TrafficSummary> {
  const since = new Date(Date.now() - (days - 1) * 86400_000);
  since.setHours(0, 0, 0, 0);

  const websites = await db.website.findMany({
    where: { organizationId, ...(websiteId ? { id: websiteId } : {}) },
    select: { id: true },
  });
  const siteIds = (
    await db.trackingSite.findMany({ where: { websiteId: { in: websites.map((w) => w.id) } }, select: { id: true } })
  ).map((s) => s.id);

  const sessions = siteIds.length
    ? await db.trackingSession.findMany({
        where: { trackingSiteId: { in: siteIds }, startedAt: { gte: since } },
        select: { visitorId: true, pageviews: true, source: true, device: true, country: true, landingPage: true, startedAt: true },
      })
    : [];

  const conversions = siteIds.length
    ? await db.conversionEvent.findMany({
        where: { trackingSiteId: { in: siteIds }, createdAt: { gte: since } },
        select: { createdAt: true, valueCents: true },
      })
    : [];

  const byDate = new Map<string, { sessions: number; visitors: Set<string>; pageviews: number; conversions: number }>();
  for (let i = 0; i < days; i++) {
    const d = new Date(since.getTime() + i * 86400_000).toISOString().slice(0, 10);
    byDate.set(d, { sessions: 0, visitors: new Set(), pageviews: 0, conversions: 0 });
  }
  for (const s of sessions) {
    const key = s.startedAt.toISOString().slice(0, 10);
    const row = byDate.get(key);
    if (!row) continue;
    row.sessions++;
    row.visitors.add(s.visitorId);
    row.pageviews += s.pageviews;
  }
  for (const c of conversions) {
    const row = byDate.get(c.createdAt.toISOString().slice(0, 10));
    if (row) row.conversions++;
  }

  const tally = (getter: (s: (typeof sessions)[number]) => string | null) => {
    const m = new Map<string, number>();
    for (const s of sessions) {
      const k = getter(s) || "unknown";
      m.set(k, (m.get(k) ?? 0) + 1);
    }
    return [...m.entries()].sort((a, b) => b[1] - a[1]).map(([name, count]) => ({ name, sessions: count }));
  };

  return {
    days,
    series: [...byDate.entries()].map(([date, row]) => ({
      date,
      sessions: row.sessions,
      visitors: row.visitors.size,
      pageviews: row.pageviews,
      conversions: row.conversions,
    })),
    totals: {
      sessions: sessions.length,
      visitors: new Set(sessions.map((s) => s.visitorId)).size,
      pageviews: sessions.reduce((a, s) => a + s.pageviews, 0),
      conversions: conversions.length,
      conversionValueCents: conversions.reduce((a, c) => a + c.valueCents, 0),
    },
    sources: tally((s) => s.source),
    devices: tally((s) => s.device),
    countries: tally((s) => s.country),
    landingPages: tally((s) => s.landingPage),
  };
}

export async function getCampaignTotals(organizationId: string, websiteId: string | null, days = 30) {
  const since = new Date(Date.now() - days * 86400_000);
  const campaigns = await db.campaign.findMany({
    where: { organizationId, ...(websiteId ? { websiteId } : {}) },
    include: {
      website: { select: { name: true } },
      budget: true,
      statistics: { where: { date: { gte: since } } },
    },
    orderBy: { createdAt: "desc" },
  });
  return campaigns.map((c) => ({
    id: c.id,
    name: c.name,
    channel: c.channel,
    status: c.status,
    website: c.website.name,
    providerCampaignId: c.providerCampaignId,
    impressions: c.statistics.reduce((a, s) => a + s.impressions, 0),
    clicks: c.statistics.reduce((a, s) => a + s.clicks, 0),
    conversions: c.statistics.reduce((a, s) => a + s.conversions, 0),
    spendCents: c.budget?.spentCents ?? 0,
    currency: c.currency,
    updatedAt: c.updatedAt,
  }));
}
