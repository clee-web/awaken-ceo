import "server-only";
import { ProviderError, providerFetch, type CreateCampaignInput, type DailyStat, type ProviderAccount, type ProviderCreds, type ProviderResult, type TrafficProvider } from "./types";

const API = "https://googleads.googleapis.com/v18";

export class GoogleAdsProvider implements TrafficProvider {
  readonly provider = "google_ads";
  private creds: ProviderCreds;
  private developerToken: string;

  constructor(creds: ProviderCreds) {
    this.creds = creds;
    this.developerToken = process.env.GOOGLE_ADS_DEVELOPER_TOKEN || creds.developerToken || "";
  }

  private requireCreds() {
    for (const key of ["refreshToken", "clientId", "clientSecret", "customerId"]) {
      if (!this.creds[key]) throw new ProviderError(`Google Ads connection requires ${key}.`, 400);
    }
    if (!this.developerToken) {
      throw new ProviderError(
        "Google Ads developer token is not configured. Set GOOGLE_ADS_DEVELOPER_TOKEN on the server or provide one in the connection form.",
        400
      );
    }
  }

  private async accessToken(): Promise<string> {
    const body = new URLSearchParams({
      client_id: this.creds.clientId,
      client_secret: this.creds.clientSecret,
      refresh_token: this.creds.refreshToken,
      grant_type: "refresh_token",
    });
    const res = await providerFetch(this.provider, "https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body,
    });
    const json = (await res.json().catch(() => ({}))) as { access_token?: string; error_description?: string };
    if (!res.ok || !json.access_token) {
      throw new ProviderError(`Google OAuth token exchange failed: ${json.error_description ?? res.status}`, 401);
    }
    return json.access_token;
  }

  private async headers(): Promise<Record<string, string>> {
    this.requireCreds();
    const token = await this.accessToken();
    const headers: Record<string, string> = {
      authorization: `Bearer ${token}`,
      "developer-token": this.developerToken,
      "content-type": "application/json",
    };
    if (this.creds.loginCustomerId) headers["login-customer-id"] = this.creds.loginCustomerId;
    return headers;
  }

  private customerPath() {
    return this.creds.customerId.replace(/-/g, "");
  }

  async connectAccount(creds: ProviderCreds): Promise<ProviderResult<ProviderAccount>> {
    this.creds = creds;
    this.developerToken = process.env.GOOGLE_ADS_DEVELOPER_TOKEN || creds.developerToken || "";
    return this.validateCredentials();
  }

  async validateCredentials(): Promise<ProviderResult<ProviderAccount>> {
    try {
      const account = await this.getAccount();
      return account;
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : "Google Ads validation failed", status: 401 };
    }
  }

  async getAccount(): Promise<ProviderResult<ProviderAccount>> {
    const headers = await this.headers();
    const res = await providerFetch(this.provider, `${API}/customers/${this.customerPath()}/googleAds:search`, {
      method: "POST",
      headers,
      body: JSON.stringify({ query: "SELECT customer.id, customer.descriptive_name, customer.currency_code FROM customer LIMIT 1" }),
    });
    const json = (await res.json().catch(() => ({}))) as { results?: { customer?: { id?: string; descriptiveName?: string; descriptive_name?: string; currencyCode?: string } }[]; error?: { message?: string } };
    if (!res.ok) return { ok: false, error: `Google Ads API: ${json.error?.message ?? `HTTP ${res.status}`}`, status: res.status };
    const c = json.results?.[0]?.customer;
    if (!c?.id) return { ok: false, error: "Google Ads API returned no customer. Check the customer ID and access.", status: 403 };
    return { ok: true, data: { id: c.id, name: c.descriptiveName ?? c.descriptive_name ?? `Google Ads ${c.id}` } };
  }

  async createCampaign(input: CreateCampaignInput): Promise<ProviderResult<{ providerCampaignId: string; status: string; response: unknown }>> {
    const headers = await this.headers();
    const cid = this.customerPath();
    const budgetName = `${input.name} budget ${Date.now()}`;
    const operations: Record<string, unknown>[] = [
      {
        campaignBudgetOperation: {
          create: {
            name: budgetName,
            amountMicros: String(Math.max(input.dailyBudgetCents, 100) * 10_000),
            deliveryMethod: "STANDARD",
            explicitlyShared: false,
          },
        },
      },
    ];
    const campaign: Record<string, unknown> = {
      name: input.name,
      status: "PAUSED",
      advertisingChannelType: "SEARCH",
      campaignBudget: `customers/${cid}/campaignBudgets/-1`,
      manualCpc: {},
      startDate: (input.startDate ?? new Date()).toISOString().slice(0, 10),
    };
    if (input.endDate) campaign.endDate = input.endDate.toISOString().slice(0, 10);
    operations.push({ campaignOperation: { create: campaign } });

    // Google Ads requires the budget resource name for the campaign. Create the
    // budget first (real API call), then create the campaign referencing it.
    const budgetRes = await providerFetch(this.provider, `${API}/customers/${cid}/campaignBudgets:mutate`, {
      method: "POST",
      headers,
      body: JSON.stringify({ operations: [operations[0]] }),
    });
    const budgetJson = (await budgetRes.json().catch(() => ({}))) as { results?: { resourceName?: string }[]; error?: { message?: string } };
    if (!budgetRes.ok) return { ok: false, error: `Google Ads budget creation failed: ${budgetJson.error?.message ?? budgetRes.status}`, status: budgetRes.status };
    const budgetResource = budgetJson.results?.[0]?.resourceName;
    if (!budgetResource) return { ok: false, error: "Google Ads budget creation returned no resource name.", status: 502 };

    campaign.campaignBudget = budgetResource;
    const createRes = await providerFetch(this.provider, `${API}/customers/${cid}/campaigns:mutate`, {
      method: "POST",
      headers,
      body: JSON.stringify({ operations: [{ create: campaign }] }),
    });
    const createJson = (await createRes.json().catch(() => ({}))) as { results?: { resourceName?: string }[]; error?: { message?: string } };
    if (!createRes.ok) return { ok: false, error: `Google Ads campaign creation failed: ${createJson.error?.message ?? createRes.status}`, status: createRes.status };
    const resourceName = createJson.results?.[0]?.resourceName;
    const id = resourceName?.split("/").pop();
    if (!id) return { ok: false, error: "Google Ads returned no campaign ID.", status: 502 };
    return { ok: true, data: { providerCampaignId: id, status: "PAUSED", response: createJson } };
  }

  async updateCampaign(providerCampaignId: string, input: Partial<CreateCampaignInput>) {
    if (!input.name) return { ok: false as const, error: "Only name updates are supported through this endpoint." };
    const headers = await this.headers();
    const res = await providerFetch(this.provider, `${API}/customers/${this.customerPath()}/campaigns:mutate`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        operations: [{ update: { resourceName: `customers/${this.customerPath()}/campaigns/${providerCampaignId}`, name: input.name }, updateMask: "name" }],
      }),
    });
    const json = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
    return res.ok ? { ok: true as const, data: json } : { ok: false as const, error: `Google Ads update failed: ${json.error?.message ?? res.status}`, status: res.status };
  }

  private async setStatus(providerCampaignId: string, status: "PAUSED" | "ENABLED") {
    const headers = await this.headers();
    const res = await providerFetch(this.provider, `${API}/customers/${this.customerPath()}/campaigns:mutate`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        operations: [{ update: { resourceName: `customers/${this.customerPath()}/campaigns/${providerCampaignId}`, status }, updateMask: "status" }],
      }),
    });
    const json = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
    return res.ok ? { ok: true as const, data: json } : { ok: false as const, error: `Google Ads status change failed: ${json.error?.message ?? res.status}`, status: res.status };
  }

  pauseCampaign(id: string) {
    return this.setStatus(id, "PAUSED");
  }

  resumeCampaign(id: string) {
    return this.setStatus(id, "ENABLED");
  }

  async getCampaign(providerCampaignId: string) {
    const headers = await this.headers();
    const res = await providerFetch(this.provider, `${API}/customers/${this.customerPath()}/googleAds:search`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        query: `SELECT campaign.id, campaign.name, campaign.status FROM campaign WHERE campaign.id = ${Number(providerCampaignId) || 0}`,
      }),
    });
    const json = (await res.json().catch(() => ({}))) as { results?: { campaign?: { status?: string } }[]; error?: { message?: string } };
    if (!res.ok) return { ok: false as const, error: `Google Ads query failed: ${json.error?.message ?? res.status}`, status: res.status };
    const raw = json.results?.[0]?.campaign;
    const map: Record<string, string> = { ENABLED: "active", PAUSED: "paused", REMOVED: "archived" };
    return { ok: true as const, data: { status: map[raw?.status ?? ""] ?? "unknown", raw: json } };
  }

  async getCampaignStatistics(providerCampaignId: string, range: { from: string; to: string }) {
    const headers = await this.headers();
    const res = await providerFetch(this.provider, `${API}/customers/${this.customerPath()}/googleAds:search`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        query: `SELECT campaign.id, segments.date, metrics.impressions, metrics.clicks, metrics.cost_micros, metrics.conversions FROM campaign WHERE campaign.id = ${Number(providerCampaignId) || 0} AND segments.date BETWEEN '${range.from}' AND '${range.to}'`,
      }),
    });
    const json = (await res.json().catch(() => ({}))) as {
      results?: { segments?: { date?: string }; metrics?: { impressions?: string; clicks?: string; costMicros?: string; cost_micros?: string; conversions?: number | string } }[];
      error?: { message?: string };
    };
    if (!res.ok) return { ok: false as const, error: `Google Ads stats failed: ${json.error?.message ?? res.status}`, status: res.status };
    const stats: DailyStat[] = (json.results ?? []).map((r) => ({
      date: r.segments?.date ?? "",
      impressions: Number(r.metrics?.impressions ?? 0),
      clicks: Number(r.metrics?.clicks ?? 0),
      conversions: Math.round(Number(r.metrics?.conversions ?? 0)),
      spendCents: Math.round(Number(r.metrics?.costMicros ?? r.metrics?.cost_micros ?? 0) / 10_000),
    }));
    return { ok: true as const, data: stats };
  }

  async getAvailableBudget() {
    // Google Ads bills the customer's own account directly; no Awaken-managed budget.
    return { ok: true as const, data: { currency: null, amountCents: null } };
  }

  async getConversions(providerCampaignId: string, range: { from: string; to: string }) {
    const stats = await this.getCampaignStatistics(providerCampaignId, range);
    if (!stats.ok) return stats;
    return { ok: true as const, data: stats.data.reduce((acc, s) => acc + s.conversions, 0) };
  }
}
