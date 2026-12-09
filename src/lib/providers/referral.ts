import "server-only";
import { db } from "../db";
import type { CreateCampaignInput, DailyStat, ProviderAccount, ProviderCreds, ProviderResult, TrafficProvider } from "./types";

/**
 * Awaken Referral Network — an internal, first-party distribution channel.
 * Traffic is measured by our own tracking script on the customer site using the
 * campaign UTM tag; no simulated numbers are produced here.
 */
export class ReferralProvider implements TrafficProvider {
  readonly provider = "referral";
  private organizationId: string;

  constructor(organizationId: string) {
    this.organizationId = organizationId;
  }

  private async orgName(): Promise<string> {
    const org = await db.organization.findUnique({ where: { id: this.organizationId }, select: { name: true } });
    return org?.name ?? "Workspace";
  }

  async connectAccount(): Promise<ProviderResult<ProviderAccount>> {
    return this.validateCredentials();
  }

  async validateCredentials(): Promise<ProviderResult<ProviderAccount>> {
    const name = await this.orgName();
    return { ok: true, data: { id: this.organizationId, name: `Awaken Referral Network — ${name}` } };
  }

  async getAccount(): Promise<ProviderResult<ProviderAccount>> {
    return this.validateCredentials();
  }

  async createCampaign(input: CreateCampaignInput) {
    return {
      ok: true as const,
      data: { providerCampaignId: input.campaignId ?? `referral-${Date.now()}`, status: "active", response: { via: "awaken-referral-network" } },
    };
  }

  async updateCampaign() {
    return { ok: true as const, data: { note: "Referral destination is stored locally and updated immediately." } };
  }

  async pauseCampaign(providerCampaignId: string) {
    return { ok: true as const, data: { note: `Referral link for ${providerCampaignId} will be disabled while paused.` } };
  }

  async resumeCampaign() {
    return { ok: true as const, data: { note: "Referral link resumed." } };
  }

  async getCampaign(providerCampaignId: string) {
    return { ok: true as const, data: { status: "active", raw: { providerCampaignId } } };
  }

  async getCampaignStatistics(providerCampaignId: string, range: { from: string; to: string }): Promise<ProviderResult<DailyStat[]>> {
    const campaign = await db.campaign.findUnique({ where: { id: providerCampaignId }, select: { id: true } });
    if (!campaign) return { ok: false, error: "Referral campaign not found." };
    const tag = `referral-${providerCampaignId}`;
    const sessions = await db.trackingSession.findMany({
      where: {
        campaignName: tag,
        startedAt: { gte: new Date(`${range.from}T00:00:00Z`), lte: new Date(`${range.to}T23:59:59Z`) },
      },
      select: { startedAt: true, visitorId: true },
    });
    const conversions = await db.conversionEvent.findMany({
      where: {
        utmCampaign: tag,
        createdAt: { gte: new Date(`${range.from}T00:00:00Z`), lte: new Date(`${range.to}T23:59:59Z`) },
      },
      select: { createdAt: true },
    });
    const byDay = new Map<string, { visitors: Set<string>; sessions: number; conversions: number }>();
    for (const s of sessions) {
      const day = s.startedAt.toISOString().slice(0, 10);
      const row = byDay.get(day) ?? { visitors: new Set<string>(), sessions: 0, conversions: 0 };
      row.visitors.add(s.visitorId);
      row.sessions++;
      byDay.set(day, row);
    }
    for (const c of conversions) {
      const day = c.createdAt.toISOString().slice(0, 10);
      const row = byDay.get(day) ?? { visitors: new Set<string>(), sessions: 0, conversions: 0 };
      row.conversions++;
      byDay.set(day, row);
    }
    const stats: DailyStat[] = [...byDay.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, row]) => ({
        date,
        impressions: row.sessions,
        clicks: row.sessions,
        conversions: row.conversions,
        spendCents: 0,
      }));
    return { ok: true, data: stats };
  }

  async getAvailableBudget() {
    const wallet = await db.wallet.findUnique({ where: { organizationId: this.organizationId } });
    return { ok: true as const, data: { currency: wallet?.currency ?? "USD", amountCents: wallet?.balanceCents ?? 0 } };
  }

  async getConversions(providerCampaignId: string, range: { from: string; to: string }) {
    const stats = await this.getCampaignStatistics(providerCampaignId, range);
    if (!stats.ok) return stats;
    return { ok: true as const, data: stats.data.reduce((acc, s) => acc + s.conversions, 0) };
  }
}
