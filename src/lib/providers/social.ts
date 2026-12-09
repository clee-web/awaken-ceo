import "server-only";
import { ProviderError, providerFetch, type CreateCampaignInput, type DailyStat, type ProviderAccount, type ProviderCreds, type ProviderResult, type TrafficProvider } from "./types";

const GRAPH = "https://graph.facebook.com/v21.0";

/**
 * Social distribution adapter — publishes to a connected Facebook Page.
 * Credentials: pageId, pageAccessToken. Insights for link clicks require
 * additional page permissions and are reported as unavailable rather than guessed.
 */
export class SocialProvider implements TrafficProvider {
  readonly provider = "social";
  private creds: ProviderCreds;

  constructor(creds: ProviderCreds) {
    this.creds = creds;
  }

  private requireCreds() {
    if (!this.creds.pageId) throw new ProviderError("Social connection requires a Page ID.", 400);
    if (!this.creds.pageAccessToken) throw new ProviderError("Social connection requires a Page access token.", 400);
  }

  private async graph(path: string, init: RequestInit = {}) {
    this.requireCreds();
    const url = new URL(`${GRAPH}${path}`);
    url.searchParams.set("access_token", this.creds.pageAccessToken);
    return providerFetch(this.provider, url.toString(), init, 30_000);
  }

  async connectAccount(creds: ProviderCreds): Promise<ProviderResult<ProviderAccount>> {
    this.creds = creds;
    return this.validateCredentials();
  }

  async validateCredentials(): Promise<ProviderResult<ProviderAccount>> {
    try {
      this.requireCreds();
      const res = await this.graph(`/${this.creds.pageId}?fields=id,name`);
      const json = (await res.json().catch(() => ({}))) as { id?: string; name?: string; error?: { message?: string } };
      if (!res.ok || !json.id) return { ok: false, error: `Facebook Page API: ${json.error?.message ?? res.status}`, status: res.status };
      return { ok: true, data: { id: json.id, name: json.name ?? json.id } };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : "Social validation failed", status: 401 };
    }
  }

  async getAccount(): Promise<ProviderResult<ProviderAccount>> {
    return this.validateCredentials();
  }

  async createCampaign(input: CreateCampaignInput) {
    const message = input.creative.postText ?? `${input.name} — ${input.landingPage}`;
    const url = new URL(`${GRAPH}/${this.creds.pageId}/feed`);
    const body = new URLSearchParams({ message, link: input.landingPage, access_token: this.creds.pageAccessToken });
    const scheduleAt = input.startDate ? Math.floor(input.startDate.getTime() / 1000) : 0;
    if (scheduleAt > Math.floor(Date.now() / 1000) + 600) {
      body.set("published", "false");
      body.set("scheduled_publish_time", String(scheduleAt));
    }
    const res = await providerFetch(this.provider, url.toString(), {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body,
    }, 30_000);
    const json = (await res.json().catch(() => ({}))) as { id?: string; error?: { message?: string } };
    if (!res.ok || !json.id) return { ok: false as const, error: `Page post failed: ${json.error?.message ?? res.status}`, status: res.status };
    return {
      ok: true as const,
      data: { providerCampaignId: json.id, status: scheduleAt > Date.now() / 1000 + 600 ? "scheduled" : "active", response: json },
    };
  }

  async updateCampaign() {
    return { ok: false as const, error: "Published and scheduled Page posts cannot be edited through this adapter." };
  }

  async pauseCampaign() {
    return { ok: false as const, error: "Meta does not support pausing a Page post. Delete the post in Facebook to stop distribution." };
  }

  async resumeCampaign() {
    return { ok: false as const, error: "Meta does not support resuming a Page post." };
  }

  async getCampaign(providerCampaignId: string) {
    const res = await this.graph(`/${providerCampaignId}?fields=id,created_time,permalink_url`);
    const json = (await res.json().catch(() => ({}))) as { id?: string; error?: { message?: string } };
    if (!res.ok || !json.id) return { ok: false as const, error: `Post query failed: ${json.error?.message ?? res.status}`, status: res.status };
    return { ok: true as const, data: { status: "active", raw: json } };
  }

  async getCampaignStatistics(_providerCampaignId: string): Promise<ProviderResult<DailyStat[]>> {
    return { ok: false, error: "Page post link-click insights require page insights permissions and are not available in this connection." };
  }

  async getAvailableBudget() {
    return { ok: true as const, data: { currency: null, amountCents: null } };
  }

  async getConversions() {
    return { ok: true as const, data: 0 };
  }
}
