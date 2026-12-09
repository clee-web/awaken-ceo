import "server-only";
import { db } from "../db";
import { decrypt } from "../crypto";
import { ProviderError, type TrafficProvider, type ProviderCreds } from "./types";
import { GoogleAdsProvider } from "./google-ads";
import { MetaAdsProvider } from "./meta-ads";
import { TikTokAdsProvider } from "./tiktok-ads";
import { EmailProvider } from "./email";
import { SocialProvider } from "./social";
import { ReferralProvider } from "./referral";

export type Channel = "google_ads" | "meta_ads" | "tiktok_ads" | "social" | "referral" | "email";

export type CredentialField = {
  key: string;
  label: string;
  secret?: boolean;
  placeholder?: string;
  help?: string;
};

export type ChannelMeta = {
  id: Channel;
  name: string;
  blurb: string;
  builtin?: boolean;
  credentialFields: CredentialField[];
  docsUrl?: string;
};

export const CHANNELS: ChannelMeta[] = [
  {
    id: "google_ads",
    name: "Google Ads",
    blurb: "Search, Display and Performance Max campaigns in the customer's own Google Ads account.",
    credentialFields: [
      { key: "customerId", label: "Customer ID", placeholder: "123-456-7890" },
      { key: "loginCustomerId", label: "Manager account ID (optional)", placeholder: "987-654-3210" },
      { key: "clientId", label: "OAuth client ID" },
      { key: "clientSecret", label: "OAuth client secret", secret: true },
      { key: "refreshToken", label: "OAuth refresh token", secret: true },
    ],
    docsUrl: "https://developers.google.com/google-ads/api/docs/get-started/introduction",
  },
  {
    id: "meta_ads",
    name: "Meta Ads",
    blurb: "Facebook & Instagram campaigns through the Meta Marketing API.",
    credentialFields: [
      { key: "adAccountId", label: "Ad account ID", placeholder: "act_1234567890" },
      { key: "accessToken", label: "User access token", secret: true },
    ],
    docsUrl: "https://developers.facebook.com/docs/marketing-apis",
  },
  {
    id: "tiktok_ads",
    name: "TikTok Ads",
    blurb: "Campaigns through the TikTok Marketing API (requires approved app access).",
    credentialFields: [
      { key: "advertiserId", label: "Advertiser ID" },
      { key: "accessToken", label: "Access token", secret: true },
    ],
    docsUrl: "https://business-api.tiktok.com/portal/docs",
  },
  {
    id: "social",
    name: "Social distribution",
    blurb: "Publish tracked posts with UTM links to a connected Facebook Page.",
    credentialFields: [
      { key: "pageId", label: "Page ID" },
      { key: "pageAccessToken", label: "Page access token", secret: true },
    ],
    docsUrl: "https://developers.facebook.com/docs/pages-api",
  },
  {
    id: "referral",
    name: "Publisher referrals",
    blurb: "First-party referral network. Visits are measured by the Awaken tracker on your site.",
    builtin: true,
    credentialFields: [],
  },
  {
    id: "email",
    name: "Email marketing",
    blurb: "Consent-based email campaigns via Mailchimp audiences.",
    credentialFields: [
      { key: "apiKey", label: "Mailchimp API key", secret: true, placeholder: "abc123-us14" },
      { key: "listId", label: "Audience (list) ID" },
      { key: "fromName", label: "From name", placeholder: "Awaken" },
      { key: "replyTo", label: "Reply-to address", placeholder: "hello@example.com" },
    ],
    docsUrl: "https://mailchimp.com/developer/marketing/api/",
  },
];

export function channelMeta(channel: string): ChannelMeta | undefined {
  return CHANNELS.find((c) => c.id === channel);
}

export function providerFromCreds(channel: Channel, creds: ProviderCreds): TrafficProvider {
  switch (channel) {
    case "google_ads":
      return new GoogleAdsProvider(creds);
    case "meta_ads":
      return new MetaAdsProvider(creds);
    case "tiktok_ads":
      return new TikTokAdsProvider(creds);
    case "email":
      return new EmailProvider(creds);
    case "social":
      return new SocialProvider(creds);
    case "referral":
      return new ReferralProvider("");
    default:
      throw new ProviderError(`Unsupported channel: ${channel}`, 400);
  }
}

export async function getAdapter(channel: Channel, organizationId: string): Promise<TrafficProvider> {
  if (channel === "referral") return new ReferralProvider(organizationId);

  const account = await db.connectedAccount.findUnique({
    where: { organizationId_provider: { organizationId, provider: channel } },
    include: { credentials: true },
  });
  if (!account || account.status !== "connected" || !account.credentials) {
    throw new ProviderError(`${channelMeta(channel)?.name ?? channel} is not connected. Connect an authorized account in Integrations first.`, 409);
  }
  let creds: ProviderCreds = {};
  try {
    creds = JSON.parse(decrypt(account.credentials.encryptedData)) as ProviderCreds;
  } catch {
    throw new ProviderError(`${channelMeta(channel)?.name ?? channel} credentials could not be decrypted. Reconnect the account.`, 409);
  }
  return providerFromCreds(channel, creds);
}

export async function connectionStatus(organizationId: string): Promise<Record<string, { status: string; accountName: string | null; lastError: string | null; lastVerifiedAt: Date | null }>> {
  const accounts = await db.connectedAccount.findMany({ where: { organizationId } });
  const result: Record<string, { status: string; accountName: string | null; lastError: string | null; lastVerifiedAt: Date | null }> = {};
  for (const ch of CHANNELS) {
    if (ch.builtin) {
      result[ch.id] = { status: "connected", accountName: "Built-in Awaken Referral Network", lastError: null, lastVerifiedAt: new Date() };
      continue;
    }
    const acc = accounts.find((a) => a.provider === ch.id);
    result[ch.id] = {
      status: acc?.status ?? "disconnected",
      accountName: acc?.accountName ?? null,
      lastError: acc?.lastError ?? null,
      lastVerifiedAt: acc?.lastVerifiedAt ?? null,
    };
  }
  return result;
}
