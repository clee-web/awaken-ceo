import "server-only";
import { db } from "../db";
import { getAdapter, channelMeta, type Channel } from "../providers";
import { ProviderError, daysAgoIso, todayIso } from "../providers/types";
import { buildUtmUrl } from "../utm";
export { buildUtmUrl };

function parseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export async function recordStatus(campaignId: string, toStatus: string, reason: string, detail?: unknown) {
  const current = await db.campaign.findUnique({ where: { id: campaignId }, select: { status: true } });
  await db.campaignStatusHistory.create({
    data: {
      campaignId,
      fromStatus: current?.status ?? null,
      toStatus,
      reason,
      detail: detail ? JSON.stringify(detail).slice(0, 5000) : null,
    },
  });
  await db.campaign.update({ where: { id: campaignId }, data: { status: toStatus } });
}

export async function launchCampaign(campaignId: string): Promise<{ status: string; providerCampaignId: string | null; message: string }> {
  const campaign = await db.campaign.findUnique({
    where: { id: campaignId },
    include: { budget: true, targets: true, settings: true, website: true },
  });
  if (!campaign) throw new Error("Campaign not found");
  if (!["draft", "failed", "rejected"].includes(campaign.status)) {
    throw new ProviderError(`Campaign is ${campaign.status}; only draft or failed campaigns can be launched.`, 409);
  }
  if (!campaign.budget) throw new ProviderError("Campaign has no budget configured.", 400);
  if (!campaign.landingPage) throw new ProviderError("Campaign has no landing page.", 400);

  const channel = campaign.channel as Channel;
  const meta = channelMeta(channel);
  if (!meta) throw new ProviderError(`Unknown channel ${channel}.`, 400);

  const utm = parseJson<Record<string, string>>(campaign.utm, {});
  const creative = parseJson<Record<string, string>>(campaign.settings?.creative ?? "{}", {});
  const target = campaign.targets[0];

  if (channel === "referral") {
    const tag = `referral-${campaign.id}`;
    const referralUtm = { ...utm, utm_source: "awaken", utm_medium: "referral", utm_campaign: tag };
    await db.campaign.update({
      where: { id: campaignId },
      data: { providerCampaignId: campaign.id, utm: JSON.stringify(referralUtm), providerError: null },
    });
    const future = campaign.startDate && campaign.startDate.getTime() > Date.now() + 60_000;
    const status = future ? "scheduled" : "active";
    await recordStatus(campaignId, status, "Referral network link activated (first-party, measured by Awaken tracker)", { tag });
    return { status, providerCampaignId: campaign.id, message: "Referral campaign activated. Traffic is measured on your tracked website." };
  }

  const adapter = await getAdapter(channel, campaign.organizationId);
  const input = {
    name: campaign.name,
    objective: campaign.objective,
    landingPage: buildUtmUrl(campaign.landingPage, utm),
    dailyBudgetCents: campaign.budget.dailyCents,
    totalBudgetCents: campaign.budget.totalCents,
    currency: campaign.currency,
    startDate: campaign.startDate,
    endDate: campaign.endDate,
    countries: target?.country ? [target.country] : [],
    languages: target?.language ? [target.language] : [],
    devices: target?.device ? [target.device] : [],
    utm,
    creative,
    campaignId: campaign.id,
  };

  await db.campaign.update({ where: { id: campaignId }, data: { status: "creating", providerError: null } });
  const result = await adapter.createCampaign(input);
  if (!result.ok) {
    await db.campaign.update({ where: { id: campaignId }, data: { status: "failed", providerError: result.error } });
    await recordStatus(campaignId, "failed", `Provider rejected campaign: ${result.error}`, { error: result.error });
    throw new ProviderError(`Provider rejected the campaign: ${result.error}`, 502);
  }

  const localStatus =
    result.data.status === "ACTIVE" || result.data.status === "active"
      ? "active"
      : result.data.status === "scheduled"
        ? "scheduled"
        : "paused";
  await db.campaign.update({
    where: { id: campaignId },
    data: { providerCampaignId: result.data.providerCampaignId, providerError: null, status: localStatus },
  });
  await db.campaignStatusHistory.create({
    data: {
      campaignId,
      fromStatus: "creating",
      toStatus: localStatus,
      reason: `Confirmed by ${meta.name} (provider status: ${result.data.status})`,
      detail: JSON.stringify(result.data.response).slice(0, 5000),
    },
  });
  return {
    status: localStatus,
    providerCampaignId: result.data.providerCampaignId,
    message:
      localStatus === "paused"
        ? `${meta.name} created the campaign in paused state. Use Resume to send the activation request to the provider.`
        : `${meta.name} confirmed campaign creation (status: ${localStatus}).`,
  };
}

export async function setCampaignRunningState(campaignId: string, action: "pause" | "resume"): Promise<string> {
  const campaign = await db.campaign.findUnique({ where: { id: campaignId } });
  if (!campaign) throw new Error("Campaign not found");
  if (!campaign.providerCampaignId) throw new ProviderError("Campaign has not been launched with its provider yet.", 409);
  if (campaign.channel === "referral") {
    const status = action === "pause" ? "paused" : "active";
    await recordStatus(campaignId, status, action === "pause" ? "Referral link paused" : "Referral link resumed");
    return status;
  }
  const adapter = await getAdapter(campaign.channel as Channel, campaign.organizationId);
  const result = action === "pause" ? await adapter.pauseCampaign(campaign.providerCampaignId) : await adapter.resumeCampaign(campaign.providerCampaignId);
  if (!result.ok) {
    await db.campaign.update({ where: { id: campaignId }, data: { providerError: result.error } });
    throw new ProviderError(result.error, 502);
  }
  const status = action === "pause" ? "paused" : "active";
  await recordStatus(campaignId, status, action === "pause" ? "Paused via provider API" : "Resumed via provider API");
  await db.campaign.update({ where: { id: campaignId }, data: { providerError: null } });
  return status;
}

const PROVIDER_STATUS_TO_LOCAL: Record<string, string> = {
  active: "active",
  paused: "paused",
  archived: "archived",
  completed: "completed",
  pending_review: "pending_review",
  scheduled: "scheduled",
  draft: "draft",
  unknown: "",
};

export async function syncCampaign(campaignId: string): Promise<{ stats: number; status: string }> {
  const campaign = await db.campaign.findUnique({ where: { id: campaignId }, include: { budget: true } });
  if (!campaign) throw new Error("Campaign not found");
  if (!campaign.providerCampaignId) throw new ProviderError("Campaign has no provider ID yet.", 409);

  const adapter = await getAdapter(campaign.channel as Channel, campaign.organizationId);
  const range = { from: daysAgoIso(30), to: todayIso() };

  const info = await adapter.getCampaign(campaign.providerCampaignId);
  if (info.ok) {
    const mapped = PROVIDER_STATUS_TO_LOCAL[info.data.status];
    if (mapped && mapped !== campaign.status && !["creating", "draft"].includes(campaign.status)) {
      await recordStatus(campaignId, mapped, "Status synchronized from provider", info.data.raw);
    }
  }

  const stats = await adapter.getCampaignStatistics(campaign.providerCampaignId, range);
  if (!stats.ok) {
    await db.providerSyncHistory.create({
      data: { provider: campaign.channel, entity: "campaign", entityId: campaignId, status: "error", detail: stats.error },
    });
    if (campaign.channel !== "referral") {
      return { stats: 0, status: campaign.status };
    }
    throw new ProviderError(stats.error, 502);
  }

  let totalSpend = 0;
  for (const row of stats.data) {
    if (!row.date) continue;
    const date = new Date(`${row.date}T00:00:00Z`);
    await db.campaignStatistic.upsert({
      where: { campaignId_date: { campaignId, date } },
      create: {
        campaignId,
        date,
        impressions: row.impressions,
        clicks: row.clicks,
        conversions: row.conversions,
        spendCents: row.spendCents,
        provider: campaign.channel,
      },
      update: {
        impressions: row.impressions,
        clicks: row.clicks,
        conversions: row.conversions,
        spendCents: row.spendCents,
        provider: campaign.channel,
        syncedAt: new Date(),
      },
    });
    totalSpend += row.spendCents;
  }
  if (campaign.budget) {
    await db.campaignBudget.update({ where: { campaignId }, data: { spentCents: totalSpend } });
  }
  await db.providerSyncHistory.create({
    data: { provider: campaign.channel, entity: "campaign", entityId: campaignId, status: "success", detail: `${stats.data.length} day(s) synchronized` },
  });
  return { stats: stats.data.length, status: campaign.status };
}
