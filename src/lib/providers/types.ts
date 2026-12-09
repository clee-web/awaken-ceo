import "server-only";
import { db } from "../db";

export type ProviderCreds = Record<string, string>;

export type ProviderResult<T> = { ok: true; data: T } | { ok: false; error: string; status?: number };

export type CreateCampaignInput = {
  name: string;
  objective: string;
  landingPage: string;
  dailyBudgetCents: number;
  totalBudgetCents: number;
  currency: string;
  startDate: Date | null;
  endDate: Date | null;
  countries: string[];
  languages: string[];
  devices: string[];
  utm: Record<string, string>;
  creative: Record<string, string>;
  campaignId?: string;
};

export type DailyStat = {
  date: string; // YYYY-MM-DD
  impressions: number;
  clicks: number;
  conversions: number;
  spendCents: number;
};

export type ProviderAccount = { id: string; name: string; scopes?: string[] };

export interface TrafficProvider {
  readonly provider: string;
  connectAccount(creds: ProviderCreds): Promise<ProviderResult<ProviderAccount>>;
  validateCredentials(): Promise<ProviderResult<ProviderAccount>>;
  getAccount(): Promise<ProviderResult<ProviderAccount>>;
  createCampaign(input: CreateCampaignInput): Promise<ProviderResult<{ providerCampaignId: string; status: string; response: unknown }>>;
  updateCampaign(providerCampaignId: string, input: Partial<CreateCampaignInput>): Promise<ProviderResult<unknown>>;
  pauseCampaign(providerCampaignId: string): Promise<ProviderResult<unknown>>;
  resumeCampaign(providerCampaignId: string): Promise<ProviderResult<unknown>>;
  getCampaign(providerCampaignId: string): Promise<ProviderResult<{ status: string; raw: unknown }>>;
  getCampaignStatistics(providerCampaignId: string, range: { from: string; to: string }): Promise<ProviderResult<DailyStat[]>>;
  getAvailableBudget(): Promise<ProviderResult<{ currency: string | null; amountCents: number | null }>>;
  getConversions(providerCampaignId: string, range: { from: string; to: string }): Promise<ProviderResult<number>>;
}

export class ProviderError extends Error {
  constructor(
    message: string,
    public status = 400
  ) {
    super(message);
  }
}

export async function providerFetch(
  provider: string,
  url: string,
  init: RequestInit,
  timeoutMs = 25_000
): Promise<Response> {
  const started = Date.now();
  try {
    const res = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
    void db.apiLog.create({
      data: {
        provider,
        method: init.method ?? "GET",
        path: new URL(url).pathname,
        status: res.status,
        durationMs: Date.now() - started,
      },
    }).catch(() => {});
    return res;
  } catch (err) {
    void db.apiLog.create({
      data: {
        provider,
        method: init.method ?? "GET",
        path: new URL(url).pathname,
        status: 0,
        durationMs: Date.now() - started,
        error: err instanceof Error ? err.message : "network error",
      },
    }).catch(() => {});
    throw new ProviderError(`${provider} API request failed: ${err instanceof Error ? err.message : "network error"}`, 502);
  }
}

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function daysAgoIso(days: number): string {
  return new Date(Date.now() - days * 86400_000).toISOString().slice(0, 10);
}
