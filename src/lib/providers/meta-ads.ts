import "server-only";
import { ProviderError, providerFetch, type CreateCampaignInput, type DailyStat, type ProviderAccount, type ProviderCreds, type ProviderResult, type TrafficProvider } from "./types";

const GRAPH = "https://graph.facebook.com/v21.0";

const OBJECTIVE_MAP: Record<string, string> = {
  visits: "OUTCOME_TRAFFIC",
  leads: "OUTCOME_LEADS",
  sales: "OUTCOME_SALES",
  awareness: "OUTCOME_AWARENESS",
  content: "OUTCOME_ENGAGEMENT",
  referral: "OUTCOME_TRAFFIC",
  app_installs: "OUTCOME_APP_PROMOTION",
};

export class MetaAdsProvider implements TrafficProvider {
  readonly provider = "meta_ads";
  private creds: ProviderCreds;

  constructor(creds: ProviderCreds) {
    this.creds = creds;
  }

  private requireCreds() {
    if (!this.creds.accessToken) throw new ProviderError("Meta connection requires a user access token.", 400);
    if (!this.creds.adAccountId) throw new ProviderError("Meta connection requires an ad account ID (act_...).", 400);
  }

  private accountPath() {
    const id = this.creds.adAccountId;
    return id.startsWith("act_") ? id : `act_${id}`;
  }

  private async graph(path: string, init: RequestInit = {}): Promise<Response> {
    const url = new URL(`${GRAPH}${path}`);
    if (!init.method || init.method === "GET") url.searchParams.set("access_token", this.creds.accessToken);
    return providerFetch(this.provider, url.toString(), init);
  }

  async connectAccount(creds: ProviderCreds): Promise<ProviderResult<ProviderAccount>> {
    this.creds = creds;
    return this.validateCredentials();
  }

  async validateCredentials(): Promise<ProviderResult<ProviderAccount>> {
    try {
      this.requireCreds();
      const res = await this.graph(`/${this.accountPath()}?fields=id,name,account_status`);
      const json = (await res.json().catch(() => ({}))) as { id?: string; name?: string; error?: { message?: string } };
      if (!res.ok || !json.id) {
        return { ok: false, error: `Meta API: ${json.error?.message ?? `HTTP ${res.status}`}`, status: res.status };
      }
      return { ok: true, data: { id: json.id, name: json.name ?? json.id } };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : "Meta validation failed", status: 401 };
    }
  }

  async getAccount(): Promise<ProviderResult<ProviderAccount>> {
    return this.validateCredentials();
  }

  async createCampaign(input: CreateCampaignInput) {
    this.requireCreds();
    const body = new URLSearchParams({
      name: input.name,
      objective: OBJECTIVE_MAP[input.objective] ?? "OUTCOME_TRAFFIC",
      status: "PAUSED",
      special_ad_categories: "[]",
      access_token: this.creds.accessToken,
    });
    if (input.dailyBudgetCents > 0) {
      body.set("daily_budget", String(input.dailyBudgetCents));
      body.set("budget_optimization", "no_budget_optimization");
    }
    const res = await providerFetch(this.provider, `${GRAPH}/${this.accountPath()}/campaigns`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body,
    });
    const json = (await res.json().catch(() => ({}))) as { id?: string; error?: { message?: string } };
    if (!res.ok || !json.id) return { ok: false as const, error: `Meta campaign creation failed: ${json.error?.message ?? res.status}`, status: res.status };
    return { ok: true as const, data: { providerCampaignId: json.id, status: "PAUSED", response: json } };
  }

  async updateCampaign(providerCampaignId: string, input: Partial<CreateCampaignInput>) {
    this.requireCreds();
    const body = new URLSearchParams({ access_token: this.creds.accessToken });
    if (input.name) body.set("name", input.name);
    const res = await providerFetch(this.provider, `${GRAPH}/${providerCampaignId}`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body });
    const json = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
    return res.ok ? { ok: true as const, data: json } : { ok: false as const, error: `Meta update failed: ${json.error?.message ?? res.status}`, status: res.status };
  }

  private async setStatus(providerCampaignId: string, status: "ACTIVE" | "PAUSED") {
    this.requireCreds();
    const body = new URLSearchParams({ status, access_token: this.creds.accessToken });
    const res = await providerFetch(this.provider, `${GRAPH}/${providerCampaignId}`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body });
    const json = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
    return res.ok ? { ok: true as const, data: json } : { ok: false as const, error: `Meta status change failed: ${json.error?.message ?? res.status}`, status: res.status };
  }

  pauseCampaign(id: string) {
    return this.setStatus(id, "PAUSED");
  }

  resumeCampaign(id: string) {
    return this.setStatus(id, "ACTIVE");
  }

  async getCampaign(providerCampaignId: string) {
    this.requireCreds();
    const res = await this.graph(`/${providerCampaignId}?fields=name,status,effective_status`);
    const json = (await res.json().catch(() => ({}))) as { status?: string; effective_status?: string; error?: { message?: string } };
    if (!res.ok) return { ok: false as const, error: `Meta query failed: ${json.error?.message ?? res.status}`, status: res.status };
    const map: Record<string, string> = { ACTIVE: "active", PAUSED: "paused", ARCHIVED: "archived", DELETED: "archived", IN_PROCESS: "pending_review" };
    return { ok: true as const, data: { status: map[json.effective_status ?? json.status ?? ""] ?? "unknown", raw: json } };
  }

  async getCampaignStatistics(providerCampaignId: string, range: { from: string; to: string }) {
    this.requireCreds();
    const url = new URL(`${GRAPH}/${providerCampaignId}/insights`);
    url.searchParams.set("fields", "impressions,clicks,spend,actions");
    url.searchParams.set("time_range", JSON.stringify({ since: range.from, until: range.to }));
    url.searchParams.set("time_increment", "1");
    url.searchParams.set("access_token", this.creds.accessToken);
    const res = await providerFetch(this.provider, url.toString(), {});
    const json = (await res.json().catch(() => ({}))) as {
      data?: { date_start?: string; impressions?: string; clicks?: string; spend?: string; actions?: { action_type: string; value: string }[] }[];
      error?: { message?: string };
    };
    if (!res.ok) return { ok: false as const, error: `Meta insights failed: ${json.error?.message ?? res.status}`, status: res.status };
    const stats: DailyStat[] = (json.data ?? []).map((row) => {
      const conversions = (row.actions ?? [])
        .filter((a) => a.action_type === "offsite_conversion.fb_pixel_lead" || a.action_type === "offsite_conversion.fb_pixel_purchase" || a.action_type === "lead" || a.action_type === "purchase")
        .reduce((acc, a) => acc + Number(a.value ?? 0), 0);
      return {
        date: row.date_start ?? "",
        impressions: Number(row.impressions ?? 0),
        clicks: Number(row.clicks ?? 0),
        conversions: Math.round(conversions),
        spendCents: Math.round(Number(row.spend ?? 0) * 100),
      };
    });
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
