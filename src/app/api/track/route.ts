import { z } from "zod";
import { ingestEvent, getTrackingSite, originAllowed, type TrackPayload } from "@/lib/tracking/ingest";
import { clientIp } from "@/lib/http";

const schema = z.object({
  siteKey: z.string().min(8).max(64),
  event: z.string().min(1).max(40),
  sessionId: z.string().max(64),
  visitorId: z.string().max(64),
  url: z.string().max(2000).optional(),
  referrer: z.string().max(2000).optional(),
  utm: z
    .object({
      source: z.string().max(200).optional(),
      medium: z.string().max(200).optional(),
      campaign: z.string().max(200).optional(),
      content: z.string().max(200).optional(),
      term: z.string().max(200).optional(),
    })
    .optional(),
  properties: z.record(z.string(), z.unknown()).optional(),
  consent: z.boolean().optional(),
  durationSec: z.number().int().min(0).max(86400).optional(),
  title: z.string().max(500).optional(),
});

async function corsHeaders(origin: string | null, allowed: boolean): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    "access-control-allow-methods": "POST, OPTIONS",
    "access-control-allow-headers": "content-type",
    "access-control-max-age": "86400",
  };
  if (origin && allowed) headers["access-control-allow-origin"] = origin;
  return headers;
}

export async function OPTIONS(req: Request) {
  const origin = req.headers.get("origin");
  const body = await req.text().catch(() => "");
  let allowed = true;
  try {
    const parsed = JSON.parse(body) as { siteKey?: string };
    if (parsed.siteKey) {
      const site = await getTrackingSite(parsed.siteKey);
      allowed = !!site && originAllowed(site, origin);
    }
  } catch {
    allowed = false;
  }
  return new Response(null, { status: 204, headers: await corsHeaders(origin, allowed) });
}

export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  const headers = { "content-type": "application/json" };
  try {
    const body = schema.parse(await req.json());
    const site = await getTrackingSite(body.siteKey);
    if (!site) return Response.json({ error: "Unknown tracking site" }, { status: 404, headers });
    const allowed = originAllowed(site, origin);
    if (!allowed) return Response.json({ error: "Origin not allowed for this site key" }, { status: 403, headers: await corsHeaders(origin, false) });

    const country = req.headers.get("cf-ipcountry") ?? req.headers.get("x-vercel-ip-country") ?? null;
    const result = await ingestEvent(body as TrackPayload, {
      ip: clientIp(req),
      ua: req.headers.get("user-agent") ?? "",
      country: country && country !== "XX" && country !== "T1" ? country.toUpperCase() : null,
    });
    if (!result.ok) return Response.json({ error: result.error }, { status: 429, headers: await corsHeaders(origin, allowed) });
    return Response.json({ ok: true }, { headers: await corsHeaders(origin, allowed) });
  } catch {
    return Response.json({ error: "Invalid tracking payload" }, { status: 422, headers });
  }
}
