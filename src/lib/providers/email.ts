import "server-only";
import { ProviderError, providerFetch, type CreateCampaignInput, type DailyStat, type ProviderAccount, type ProviderCreds, type ProviderResult, type TrafficProvider } from "./types";

/** Mailchimp email marketing adapter. Credentials: apiKey, listId, fromName, replyTo. */
export class EmailProvider implements TrafficProvider {
  readonly provider = "email";
  private creds: ProviderCreds;

  constructor(creds: ProviderCreds) {
    this.creds = creds;
  }

  private requireCreds() {
    if (!this.creds.apiKey) throw new ProviderError("Email connection requires a Mailchimp API key.", 400);
    if (!this.creds.listId) throw new ProviderError("Email connection requires an audience (list) ID.", 400);
  }

  private base(): string {
    const dc = this.creds.apiKey.split("-")[1];
    if (!dc) throw new ProviderError("Mailchimp API key must include its data-center suffix (e.g. abc123-us14).", 400);
    return `https://${dc}.api.mailchimp.com/3.0`;
  }

  private async call(path: string, init: RequestInit = {}) {
    this.requireCreds();
    return providerFetch(this.provider, `${this.base()}${path}`, {
      ...init,
      headers: {
        authorization: `Basic ${Buffer.from(`anystring:${this.creds.apiKey}`).toString("base64")}`,
        "content-type": "application/json",
        ...(init.headers ?? {}),
      },
    });
  }

  async connectAccount(creds: ProviderCreds): Promise<ProviderResult<ProviderAccount>> {
    this.creds = creds;
    return this.validateCredentials();
  }

  async validateCredentials(): Promise<ProviderResult<ProviderAccount>> {
    try {
      this.requireCreds();
      const res = await this.call(`/lists/${this.creds.listId}?fields=id,name,stats.member_count`);
      const json = (await res.json().catch(() => ({}))) as { id?: string; name?: string; detail?: string; stats?: { member_count?: number } };
      if (!res.ok || !json.id) return { ok: false, error: `Mailchimp API: ${json.detail ?? `HTTP ${res.status}`}`, status: res.status };
      return { ok: true, data: { id: json.id, name: `${json.name ?? json.id} (${json.stats?.member_count ?? 0} subscribers)` } };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : "Mailchimp validation failed", status: 401 };
    }
  }

  async getAccount(): Promise<ProviderResult<ProviderAccount>> {
    return this.validateCredentials();
  }

  async createCampaign(input: CreateCampaignInput) {
    const subject = input.creative.subject ?? input.name;
    const res = await this.call("/campaigns", {
      method: "POST",
      body: JSON.stringify({
        type: "regular",
        recipients: { list_id: this.creds.listId },
        settings: {
          subject_line: subject.slice(0, 150),
          title: input.name.slice(0, 100),
          from_name: this.creds.fromName || "Awaken",
          reply_to: this.creds.replyTo || "",
          preview_text: (input.creative.body ?? "").slice(0, 150),
        },
      }),
    });
    const json = (await res.json().catch(() => ({}))) as { id?: string; detail?: string };
    if (!res.ok || !json.id) return { ok: false as const, error: `Mailchimp campaign creation failed: ${json.detail ?? res.status}`, status: res.status };
    if (input.creative.body) {
      await this.call(`/campaigns/${json.id}/content`, {
        method: "PUT",
        body: JSON.stringify({ html: input.creative.body }),
      });
    }
    return { ok: true as const, data: { providerCampaignId: json.id, status: "scheduled", response: json } };
  }

  async updateCampaign(providerCampaignId: string, input: Partial<CreateCampaignInput>) {
    if (!input.name) return { ok: false as const, error: "Mailchimp updates in this build support title changes only." };
    const res = await this.call(`/campaigns/${providerCampaignId}`, {
      method: "PATCH",
      body: JSON.stringify({ settings: { title: input.name } }),
    });
    const json = (await res.json().catch(() => ({}))) as { detail?: string };
    return res.ok ? { ok: true as const, data: json } : { ok: false as const, error: `Mailchimp update failed: ${json.detail ?? res.status}`, status: res.status };
  }

  async pauseCampaign(providerCampaignId: string) {
    const res = await this.call(`/campaigns/${providerCampaignId}/actions/pause`);
    const json = (await res.json().catch(() => ({}))) as { detail?: string };
    return res.ok ? { ok: true as const, data: json } : { ok: false as const, error: `Mailchimp pause failed: ${json.detail ?? res.status}`, status: res.status };
  }

  async resumeCampaign(providerCampaignId: string) {
    // Resuming an email campaign means sending it to the audience.
    const res = await this.call(`/campaigns/${providerCampaignId}/actions/send`, { method: "POST" });
    const json = (await res.json().catch(() => ({}))) as { detail?: string };
    return res.ok ? { ok: true as const, data: json } : { ok: false as const, error: `Mailchimp send failed: ${json.detail ?? res.status}`, status: res.status };
  }

  async getCampaign(providerCampaignId: string) {
    const res = await this.call(`/campaigns/${providerCampaignId}?fields=id,status,emails_sent`);
    const json = (await res.json().catch(() => ({}))) as { status?: string; detail?: string };
    if (!res.ok) return { ok: false as const, error: `Mailchimp query failed: ${json.detail ?? res.status}`, status: res.status };
    const map: Record<string, string> = { sending: "active", sent: "completed", paused: "paused", save: "draft", schedule: "scheduled" };
    return { ok: true as const, data: { status: map[json.status ?? ""] ?? "unknown", raw: json } };
  }

  async getCampaignStatistics(providerCampaignId: string, range: { from: string; to: string }) {
    const res = await this.call(`/reports/${providerCampaignId}`);
    const json = (await res.json().catch(() => ({}))) as {
      emails_sent?: number;
      opens?: { opens_total?: number };
      clicks?: { clicks_total?: number };
      bounces?: { hard_bounces?: number };
      detail?: string;
    };
    if (!res.ok) return { ok: false as const, error: `Mailchimp report failed: ${json.detail ?? res.status}`, status: res.status };
    const stats: DailyStat[] = [
      {
        date: range.to,
        impressions: json.emails_sent ?? 0,
        clicks: json.clicks?.clicks_total ?? 0,
        conversions: 0,
        spendCents: 0,
      },
    ];
    return { ok: true as const, data: stats };
  }

  async getAvailableBudget() {
    return { ok: true as const, data: { currency: null, amountCents: null } };
  }

  async getConversions() {
    return { ok: true as const, data: 0 };
  }
}
