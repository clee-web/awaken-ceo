import "server-only";
import { db } from "../db";
import { decrypt, encrypt, hmacSha256Hex, timingSafeEqual } from "../crypto";

const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";

export function gscConfigured(): boolean {
  return !!(process.env.GOOGLE_OAUTH_CLIENT_ID && process.env.GOOGLE_OAUTH_CLIENT_SECRET);
}

function stateSign(payload: string): string {
  return hmacSha256Hex(process.env.AUTH_SECRET || "dev-secret", payload);
}

export function buildState(info: { websiteId: string; organizationId: string; ts: number }): string {
  const payload = Buffer.from(JSON.stringify(info)).toString("base64url");
  return `${payload}.${stateSign(payload)}`;
}

export function verifyState(state: string): { websiteId: string; organizationId: string; ts: number } | null {
  const [payload, sig] = state.split(".");
  if (!payload || !sig) return null;
  if (!timingSafeEqual(stateSign(payload), sig)) return null;
  try {
    const info = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { websiteId: string; organizationId: string; ts: number };
    if (Date.now() - info.ts > 15 * 60_000) return null;
    return info;
  } catch {
    return null;
  }
}

export function gscAuthUrl(redirectUri: string, state: string): string {
  const url = new URL(AUTH_URL);
  url.searchParams.set("client_id", process.env.GOOGLE_OAUTH_CLIENT_ID ?? "");
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "https://www.googleapis.com/auth/webmasters.readonly");
  url.searchParams.set("access_type", "offline");
  url.searchParams.set("prompt", "consent");
  url.searchParams.set("state", state);
  return url.toString();
}

export async function exchangeGoogleCode(code: string, redirectUri: string): Promise<{ refreshToken: string; accessToken: string }> {
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_OAUTH_CLIENT_ID ?? "",
      client_secret: process.env.GOOGLE_OAUTH_CLIENT_SECRET ?? "",
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
    signal: AbortSignal.timeout(20_000),
  });
  const json = (await res.json().catch(() => ({}))) as { access_token?: string; refresh_token?: string; error_description?: string };
  if (!res.ok || !json.access_token) throw new Error(`Google token exchange failed: ${json.error_description ?? res.status}`);
  if (!json.refresh_token) throw new Error("Google did not return a refresh token. Remove Awaken's access in your Google account and reconnect with consent.");
  return { refreshToken: json.refresh_token, accessToken: json.access_token };
}

async function accessTokenFromRefresh(refreshToken: string): Promise<string> {
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_OAUTH_CLIENT_ID ?? "",
      client_secret: process.env.GOOGLE_OAUTH_CLIENT_SECRET ?? "",
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
    signal: AbortSignal.timeout(20_000),
  });
  const json = (await res.json().catch(() => ({}))) as { access_token?: string; error_description?: string };
  if (!res.ok || !json.access_token) throw new Error(`Google refresh failed: ${json.error_description ?? res.status}`);
  return json.access_token;
}

export async function listGscSites(accessToken: string): Promise<{ siteUrl: string; permissionLevel: string }[]> {
  const res = await fetch("https://www.googleapis.com/webmasters/v3/sites", {
    headers: { authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(20_000),
  });
  const json = (await res.json().catch(() => ({}))) as { siteEntry?: { siteUrl: string; permissionLevel: string }[]; error?: { message?: string } };
  if (!res.ok) throw new Error(`Search Console API: ${json.error?.message ?? res.status}`);
  return json.siteEntry ?? [];
}

export function matchGscProperty(sites: { siteUrl: string }[], websiteUrl: string): string | null {
  const host = new URL(websiteUrl).hostname;
  const clean = host.replace(/^www\./, "");
  const candidates = [
    `sc-domain:${clean}`,
    `sc-domain:${host}`,
    `${new URL(websiteUrl).protocol}//${host}/`,
    `https://${host}/`,
    `http://${host}/`,
  ];
  for (const c of candidates) {
    const hit = sites.find((s) => s.siteUrl === c);
    if (hit) return hit.siteUrl;
  }
  return null;
}

export async function storeGscIntegration(websiteId: string, refreshToken: string, siteUrl: string) {
  await db.websiteIntegration.upsert({
    where: { websiteId_kind: { websiteId, kind: "gsc" } },
    create: { websiteId, kind: "gsc", status: "connected", config: JSON.stringify({ refreshToken: encrypt(refreshToken), siteUrl }) },
    update: { status: "connected", config: JSON.stringify({ refreshToken: encrypt(refreshToken), siteUrl }) },
  });
}

export async function getGscMetrics(websiteId: string, days = 28): Promise<{ clicks: number; impressions: number; ctr: number; position: number; siteUrl: string } | null> {
  const integration = await db.websiteIntegration.findUnique({ where: { websiteId_kind: { websiteId, kind: "gsc" } } });
  if (!integration || integration.status !== "connected") return null;
  try {
    const cfg = JSON.parse(integration.config) as { refreshToken: string; siteUrl: string };
    const token = await accessTokenFromRefresh(decrypt(cfg.refreshToken));
    const end = new Date(Date.now() - 86400_000).toISOString().slice(0, 10);
    const start = new Date(Date.now() - (days + 1) * 86400_000).toISOString().slice(0, 10);
    const res = await fetch(`https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(cfg.siteUrl)}/searchAnalytics/query`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ startDate: start, endDate: end, dimensions: [], rowLimit: 1 }),
      signal: AbortSignal.timeout(20_000),
    });
    const json = (await res.json().catch(() => ({}))) as { rows?: { clicks: number; impressions: number; ctr: number; position: number }[] };
    const row = json.rows?.[0];
    if (!row) return { clicks: 0, impressions: 0, ctr: 0, position: 0, siteUrl: cfg.siteUrl };
    return { clicks: row.clicks, impressions: row.impressions, ctr: row.ctr, position: row.position, siteUrl: cfg.siteUrl };
  } catch {
    return null;
  }
}
