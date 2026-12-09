import "server-only";
import { ProviderError, providerFetch, type CreateCampaignInput, type DailyStat, type ProviderAccount, type ProviderCreds, type ProviderResult, type TrafficProvider } from "./types";

const API = "https://business-api.tiktok.com/open_api/v1.3";

export class TikTokAdsProvider implements TrafficProvider {
  readonly provider = "tiktok_ads";
  private creds: ProviderCreds;

  constructor(creds: ProviderCreds) {
    this.creds = creds;
  }

  private requireCreds() {
    if (!this.creds.accessToken) throw new ProviderError("TikTok connection requires an access token.", 400);
    if (!this.creds.advertiserId) throw new ProviderError("TikTok connection requires an advertiser ID.", 400);
  }

  private async call(path: string, init: RequestInit = {}) {
    this.requireCreds();
    return providerFetch(this.provider, `${API}${path}`, {
      ...init,
      headers: { "Access-Token": this.creds.accessToken, "content-type": "application/json", ...(init.headers ?? {}) },
    });
  }

  async connectAccount(creds: ProviderCreds): Promise<ProviderResult<ProviderAccount>> {
    this.creds = creds;
    return this.validateCredentials();
  }

  async validateCredentials(): Promise<ProviderResult<ProviderAccount>> {
    try {
      this.requireCreds();
      const qs = `?advertiser_id=${encodeURIComponent(this.creds.advertiserId)}`;
      const res = await this.call(`/advertiser/info/${qs}`);
      const json = (await res.json().catch(() => ({}))) as {
        code?: number;
        message?: string;
        data?: { list?: { advertiser_id?: string; advertiser_name?: string }[] } | { advertiser_id?: string; name?: string }[];
      };
      if (!res.ok || (json.code !== undefined && json.code !== 0)) {
        return { ok: false, error: `TikTok API: ${json.message ?? `HTTP ${res.status}`} (code ${json.code ?? res.status})`, status: 401 };
      }
      const list = Array.isArray((json.data as { list?: unknown[] })?.list)
        ? ((json.data as { list: { advertiser_id?: string; advertiser_name?: string }[] }).list ?? [])
        : Array.isArray(json.data)
          ? (json.data as { advertiser_id?: string; advertiser_name?: string }[])
          : [];
      const acc = list[0];
      return { ok: true, data: { id: acc?.advertiser_id ?? this.creds.advertiserId, name: acc?.advertiser_name ?? `TikTok ${this.creds.advertiserId}` } };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : "TikTok validation failed", status: 401 };
    }
  }

  async getAccount(): Promise<ProviderResult<ProviderAccount>> {
    return this.validateCredentials();
  }

  async createCampaign(input: CreateCampaignInput) {
    this.requireCreds();
    const body = {
      advertiser_id: this.creds.advertiserId,
      campaign_name: input.name.slice(0, 100),
      objective_type: "TRAFFIC",
      budget_mode: "BUDGET_MODE_DAY",
      budget: Math.max(20, input.dailyBudgetCents / 100).toFixed(2),
      operation_status: "DISABLE",
    };
    const res = await this.call("/campaign/create/", { method: "POST", body: JSON.stringify(body) });
    const json = (await res.json().catch(() => ({}))) as { code?: number; message?: string; data?: { campaign_id?: string } };
    if (!res.ok || (json.code !== undefined && json.code !== 0) || !json.data?.campaign_id) {
      return { ok: false as const, error: `TikTok campaign creation failed: ${json.message ?? `HTTP ${res.status}`}`, status: res.status };
    }
    return { ok: true as const, data: { providerCampaignId: String(json.data.campaign_id), status: "PAUSED", response: json } };
  }

  async updateCampaign(providerCampaignId: string, input: Partial<CreateCampaignInput>) {
    if (!input.name) return { ok: false as const, error: "TikTok campaign updates in this build support name changes only." };
    const res = await this.call("/campaign/update/", {
      method: "POST",
      body: JSON.stringify({ advertiser_id: this.creds.advertiserId, campaign_id: providerCampaignId, campaign_name: input.name }),
    });
    const json = (await res.json().catch(() => ({}))) as { code?: number; message?: string };
    return res.ok && (json.code === undefined || json.code === 0)
      ? { ok: true as const, data: json }
      : { ok: false as const, error: `TikTok update failed: ${json.message ?? res.status}`, status: res.status };
  }

  private async setStatus(providerCampaignId: string, op: "ENABLE" | "DISABLE") {
    const res = await this.call("/campaign/update/status/", {
      method: "POST",
      body: JSON.stringify({
        advertiser_id: this.creds.advertiserId,
        campaign_ids: [providerCampaignId],
        operation_status: op,
      }),
    });
    const json = (await res.json().catch(() => ({}))) as { code?: number; message?: string };
    return res.ok && (json.code === undefined || json.code === 0)
      ? { ok: true as const, data: json }
      : { ok: false as const, error: `TikTok status change failed: ${json.message ?? res.status}`, status: res.status };
  }

  pauseCampaign(id: string) {
    return this.setStatus(id, "DISABLE");
  }

  resumeCampaign(id: string) {
    return this.setStatus(id, "ENABLE");
  }

  async getCampaign(providerCampaignId: string) {
    const qs = `?advertiser_id=${encodeURIComponent(this.creds.advertiserId)}&filtering=${encodeURIComponent(JSON.stringify({ campaign_ids: [providerCampaignId] }))}`;
    const res = await this.call(`/campaign/get/${qs}`);
    const json = (await res.json().catch(() => ({}))) as { code?: number; message?: string; data?: { list?: { operation_status?: string }[] } };
    if (!res.ok || (json.code !== undefined && json.code !== 0)) {
      return { ok: false as const, error: `TikTok query failed: ${json.message ?? res.status}`, status: res.status };
    }
    const status = json.data?.list?.[0]?.operation_status;
    const map: Record<string, string> = { ENABLE: "active", DISABLE: "paused", DELETE: "archived" };
    return { ok: true as const, data: { status: map[status ?? ""] ?? "unknown", raw: json } };
  }

  async getCampaignStatistics(providerCampaignId: string, range: { from: string; to: string }) {
    const qs = new URLSearchParams({
      advertiser_id: this.creds.advertiserId,
      report_type: "BASIC",
      data_level: "AUCTION_CAMPAIGN",
      dimensions: JSON.stringify(["campaign_id", "stat_time_day"]),
      metrics: JSON.stringify(["impressions", "clicks", "spend", "conversion"]),
      start_date: range.from,
      end_date: range.to,
      filtering: JSON.stringify([{ field_name: "campaign_ids", filter_type: "IN", filter_value: [providerCampaignId] }]),
    });
    const res = await this.call(`/report/integrated/get/?${qs.toString()}`);
    const json = (await res.json().catch(() => ({}))) as {
      code?: number;
      message?: string;
      data?: { list?: { dimensions?: { stat_time_day?: string }; metrics?: { impressions?: string; clicks?: string; spend?: string; conversion?: string } }[] };
    };
    if (!res.ok || (json.code !== undefined && json.code !== 0)) {
      return { ok: false as const, error: `TikTok stats failed: ${json.message ?? res.status}`, status: res.status };
    }
    const stats: DailyStat[] = (json.data?.list ?? []).map((row) => ({
      date: (row.dimensions?.stat_time_day ?? "").slice(0, 10),
      impressions: Number(row.metrics?.impressions ?? 0),
      clicks: Number(row.metrics?.clicks ?? 0),
      conversions: Math.round(Number(row.metrics?.conversion ?? 0)),
      spendCents: Math.round(Number(row.metrics?.spend ?? 0) * 100),
    }));
    return { ok: true as const, data: stats };
  }

  async getAvailableBudget() {
    return { ok: true as const, data: { currency: null, amountCents: null } };
  }

  async getConversions(providerCampaignId: string, range: { from: string; to: string }) {
    const stats = await this.getCampaignStatistics(providerCampaignId, range);
    if (!stats.ok) return stats;
    return { ok: true as const, data: stats.data.reduce((acc, s) => acc + s.conversions, 0) };
  }
}
