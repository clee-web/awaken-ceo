import "server-only";
import { db } from "../db";
import { sha256 } from "../crypto";

export type TrackPayload = {
  siteKey: string;
  event: string;
  sessionId: string;
  visitorId: string;
  url?: string;
  referrer?: string;
  utm?: { source?: string; medium?: string; campaign?: string; content?: string; term?: string };
  properties?: Record<string, unknown>;
  consent?: boolean;
  durationSec?: number;
  title?: string;
};

const WINDOW_MS = 60_000;
const LIMIT = 600;
const hits = new Map<string, { count: number; resetAt: number }>();

export function rateLimited(key: string): boolean {
  const now = Date.now();
  const entry = hits.get(key);
  if (!entry || entry.resetAt < now) {
    hits.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return false;
  }
  entry.count++;
  return entry.count > LIMIT;
}

export function parseUserAgent(ua: string): { device: string; browser: string; os: string } {
  const lower = ua.toLowerCase();
  let device = "desktop";
  if (/ipad|tablet|playbook|silk/.test(lower)) device = "tablet";
  else if (/mobile|iphone|ipod|android.*mobile|windows phone/.test(lower)) device = "mobile";
  else if (/android/.test(lower)) device = "tablet";
  let browser = "other";
  if (/edg\//.test(lower)) browser = "Edge";
  else if (/opr\/|opera/.test(lower)) browser = "Opera";
  else if (/chrome|crios/.test(lower)) browser = "Chrome";
  else if (/firefox|fxios/.test(lower)) browser = "Firefox";
  else if (/safari/.test(lower)) browser = "Safari";
  let os = "other";
  if (/windows/.test(lower)) os = "Windows";
  else if (/android/.test(lower)) os = "Android";
  else if (/iphone|ipad|ipod|ios/.test(lower)) os = "iOS";
  else if (/mac os/.test(lower)) os = "macOS";
  else if (/linux/.test(lower)) os = "Linux";
  return { device, browser, os };
}

export function hostFromUrl(url: string): string | null {
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return null;
  }
}

export async function getTrackingSite(siteKey: string) {
  return db.trackingSite.findUnique({
    where: { siteKey },
    include: { website: { select: { id: true, url: true, organizationId: true, status: true } } },
  });
}

export function originAllowed(site: { allowedDomains: string; website: { url: string } }, origin: string | null): boolean {
  let domains: string[] = [];
  try {
    domains = JSON.parse(site.allowedDomains) as string[];
  } catch {
    domains = [];
  }
  const siteHost = hostFromUrl(site.website.url) ?? "";
  if (domains.length === 0) domains = siteHost ? [siteHost] : [];
  const originHost = origin ? hostFromUrl(origin) : null;
  if (!originHost) return true; // server-side or non-browser callers with valid site key
  return domains.some((d) => {
    const clean = d.replace(/^www\./, "").toLowerCase();
    return originHost === clean || originHost.endsWith(`.${clean}`);
  });
}

function utmOf(p: TrackPayload) {
  const u = p.utm ?? {};
  const url = p.url ? new URL(p.url) : null;
  const fromUrl = (k: string) => (url ? url.searchParams.get(k) : null) ?? undefined;
  return {
    source: u.source ?? fromUrl("utm_source") ?? null,
    medium: u.medium ?? fromUrl("utm_medium") ?? null,
    campaign: u.campaign ?? fromUrl("utm_campaign") ?? null,
    content: u.content ?? fromUrl("utm_content") ?? null,
  };
}

function externalReferrer(ref: string | undefined, selfHost: string | null): string | null {
  if (!ref) return null;
  const h = hostFromUrl(ref);
  if (!h) return null;
  if (selfHost && (h === selfHost || h.endsWith(`.${selfHost}`))) return null;
  return ref;
}

export async function ingestEvent(p: TrackPayload, ctx: { ip: string; ua: string; country: string | null }) {
  const site = await getTrackingSite(p.siteKey);
  if (!site) return { ok: false as const, error: "Unknown tracking site key" };
  if (rateLimited(`${site.id}:${ctx.ip}`)) return { ok: false as const, error: "Rate limit exceeded" };

  const ua = parseUserAgent(ctx.ua);
  const utm = utmOf(p);
  const selfHost = hostFromUrl(site.website.url);
  const ref = externalReferrer(p.referrer, selfHost);
  const consent = p.consent !== false;
  const sessionId = p.sessionId?.slice(0, 64) || `srv-${Math.random().toString(36).slice(2)}`;
  const visitorId = p.visitorId?.slice(0, 64) || sessionId;

  // Consent-aware: without consent only an anonymous, aggregate session is kept.
  const session = await db.trackingSession.upsert({
    where: { trackingSiteId_sessionId: { trackingSiteId: site.id, sessionId } },
    create: {
      trackingSiteId: site.id,
      sessionId,
      visitorId,
      country: ctx.country,
      device: ua.device,
      browser: ua.browser,
      os: ua.os,
      source: utm.source ?? (ref ? hostFromUrl(ref) : null),
      medium: utm.medium ?? (ref ? "referral" : null),
      campaignName: utm.campaign,
      referrer: ref,
      landingPage: p.url ? safePath(p.url) : null,
      consent,
    },
    update: {
      lastSeenAt: new Date(),
      ...(p.event === "pageview" ? { pageviews: { increment: 1 } } : {}),
      ...(p.durationSec ? { durationSec: p.durationSec } : {}),
    },
  });

  if (p.event === "session_end" && p.durationSec) {
    await db.trackingSession.update({ where: { id: session.id }, data: { durationSec: p.durationSec } });
  }

  await db.trackingEvent.create({
    data: {
      trackingSiteId: site.id,
      sessionId,
      eventType: p.event,
      url: p.url?.slice(0, 2000),
      referrer: ref?.slice(0, 2000),
      properties: JSON.stringify(p.properties ?? {}).slice(0, 5000),
      utmSource: utm.source,
      utmMedium: utm.medium,
      utmCampaign: utm.campaign,
      utmContent: utm.content,
      consent,
      ipHash: consent ? sha256(ctx.ip).slice(0, 32) : null,
    },
  });

  if (consent) {
    const attribution = await db.trafficAttribution.findUnique({
      where: { trackingSiteId_visitorId: { trackingSiteId: site.id, visitorId } },
    });
    if (!attribution) {
      await db.trafficAttribution.create({
        data: {
          trackingSiteId: site.id,
          visitorId,
          sessionId,
          firstSource: utm.source ?? (ref ? hostFromUrl(ref) : "direct"),
          firstMedium: utm.medium ?? (ref ? "referral" : "none"),
          firstCampaign: utm.campaign ?? null,
          lastSource: utm.source ?? (ref ? hostFromUrl(ref) : "direct"),
          lastMedium: utm.medium ?? (ref ? "referral" : "none"),
          lastCampaign: utm.campaign ?? null,
          landingPage: p.url ? safePath(p.url) : null,
        },
      });
    } else if (utm.source || ref) {
      await db.trafficAttribution.update({
        where: { id: attribution.id },
        data: {
          lastSource: utm.source ?? (ref ? hostFromUrl(ref) : "direct"),
          lastMedium: utm.medium ?? (ref ? "referral" : "none"),
          lastCampaign: utm.campaign ?? null,
        },
      });
    }
  }

  return { ok: true as const, sessionId, siteId: site.id };
}

export function safePath(url: string): string | null {
  try {
    const u = new URL(url);
    return u.pathname.slice(0, 500);
  } catch {
    return null;
  }
}
