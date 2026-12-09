import { z } from "zod";
import { db } from "@/lib/db";
import { getOrgContext } from "@/lib/auth";
import { fail, handle, ok } from "@/lib/http";
import { logActivity } from "@/lib/activity";

const schema = z.object({
  websiteId: z.string().min(1),
  name: z.string().min(2).max(100),
  kind: z.enum(["lead", "purchase", "registration", "newsletter", "phone_click", "whatsapp_click", "download", "custom"]),
  eventName: z.string().min(2).max(80),
  valueCents: z.number().int().min(0).max(100_000_000).default(0),
  currency: z.string().length(3).default("USD"),
});

export async function GET(req: Request) {
  return handle(async () => {
    const ctx = await getOrgContext();
    if (!ctx) return fail("Unauthorized", 401);
    const websiteId = new URL(req.url).searchParams.get("websiteId");
    const goals = await db.conversionGoal.findMany({
      where: { organizationId: ctx.organization.id, ...(websiteId ? { websiteId } : {}) },
      include: { _count: { select: { conversions: true } } },
      orderBy: { createdAt: "asc" },
    });
    return ok({ goals });
  });
}

export async function POST(req: Request) {
  return handle(async () => {
    const ctx = await getOrgContext();
    if (!ctx) return fail("Unauthorized", 401);
    const body = schema.parse(await req.json());
    const website = await db.website.findFirst({ where: { id: body.websiteId, organizationId: ctx.organization.id } });
    if (!website) return fail("Website not found", 404);
    const goal = await db.conversionGoal.create({
      data: {
        organizationId: ctx.organization.id,
        websiteId: website.id,
        name: body.name,
        kind: body.kind,
        eventName: body.eventName,
        valueCents: body.valueCents,
        currency: body.currency.toUpperCase(),
      },
    });
    await logActivity(ctx.organization.id, ctx.user.id, "conversion_goal.created", `${body.name} on ${website.name}`);
    return ok({ goal });
  });
}
