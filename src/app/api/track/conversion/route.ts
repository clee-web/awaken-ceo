import { z } from "zod";
import { db } from "@/lib/db";
import { getTrackingSite, originAllowed } from "@/lib/tracking/ingest";

const schema = z.object({
  goalKey: z.string().min(6).max(64),
  eventId: z.string().max(120).optional(),
  sessionId: z.string().max(64).optional(),
  visitorId: z.string().max(64).optional(),
  valueCents: z.number().int().min(0).max(1_000_000_000).optional(),
  currency: z.string().length(3).optional(),
  url: z.string().max(2000).optional(),
  source: z.enum(["browser", "server"]).default("browser"),
  properties: z.record(z.string(), z.unknown()).optional(),
});

export async function OPTIONS(req: Request) {
  const origin = req.headers.get("origin");
  return new Response(null, {
    status: 204,
    headers: {
      ...(origin ? { "access-control-allow-origin": origin } : {}),
      "access-control-allow-methods": "POST, OPTIONS",
      "access-control-allow-headers": "content-type",
    },
  });
}

export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  const cors: Record<string, string> = origin ? { "access-control-allow-origin": origin } : {};
  try {
    const body = schema.parse(await req.json());
    const goal = await db.conversionGoal.findUnique({
      where: { apiKey: body.goalKey },
      include: { website: { include: { trackingSite: true } } },
    });
    if (!goal || !goal.active) return Response.json({ error: "Unknown or inactive conversion goal" }, { status: 404, headers: cors });
    if (!goal.website.trackingSite) return Response.json({ error: "Website has no tracking site" }, { status: 409, headers: cors });
    if (origin && !originAllowed({ ...goal.website.trackingSite, website: { url: goal.website.url } }, origin)) {
      return Response.json({ error: "Origin not allowed" }, { status: 403, headers: cors });
    }
    const eventId = body.eventId ?? `evt_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

    const session = body.sessionId
      ? await db.trackingSession.findUnique({
          where: { trackingSiteId_sessionId: { trackingSiteId: goal.website.trackingSite.id, sessionId: body.sessionId } },
        })
      : null;

    const existing = await db.conversionEvent.findUnique({ where: { goalId_eventId: { goalId: goal.id, eventId } } });
    if (existing) return Response.json({ ok: true, deduplicated: true }, { headers: cors });

    await db.conversionEvent.create({
      data: {
        goalId: goal.id,
        trackingSiteId: goal.website.trackingSite.id,
        sessionId: body.sessionId ?? null,
        visitorId: body.visitorId ?? session?.visitorId ?? null,
        eventId,
        source: body.source,
        valueCents: body.valueCents ?? goal.valueCents,
        currency: (body.currency ?? goal.currency).toUpperCase(),
        url: body.url ?? null,
        utmSource: session?.source ?? null,
        utmMedium: session?.medium ?? null,
        utmCampaign: session?.campaignName ?? null,
        properties: JSON.stringify(body.properties ?? {}),
      },
    });

    if (body.visitorId) {
      await db.trafficAttribution
        .update({
          where: { trackingSiteId_visitorId: { trackingSiteId: goal.website.trackingSite.id, visitorId: body.visitorId } },
          data: { converted: true },
        })
        .catch(() => {});
    }
    return Response.json({ ok: true, eventId }, { status: 201, headers: cors });
  } catch (err) {
    return Response.json({ error: err instanceof Error ? err.message : "Invalid payload" }, { status: 422, headers: cors });
  }
}
