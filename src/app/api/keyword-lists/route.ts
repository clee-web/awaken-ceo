import { z } from "zod";
import { db } from "@/lib/db";
import { getOrgContext } from "@/lib/auth";
import { fail, handle, ok } from "@/lib/http";

const itemSchema = z.object({
  phrase: z.string().min(1).max(200),
  volume: z.number().int().nullable().optional(),
  cpcCents: z.number().int().nullable().optional(),
  difficulty: z.number().int().min(0).max(100).nullable().optional(),
  intent: z.string().max(40).nullable().optional(),
  provider: z.string().max(40).nullable().optional(),
  data: z.record(z.string(), z.unknown()).optional(),
});

const schema = z.object({
  websiteId: z.string().nullable().optional(),
  name: z.string().min(2).max(120),
  items: z.array(itemSchema).min(1).max(100),
});

export async function POST(req: Request) {
  return handle(async () => {
    const ctx = await getOrgContext();
    if (!ctx) return fail("Unauthorized", 401);
    const body = schema.parse(await req.json());

    if (body.websiteId) {
      const website = await db.website.findFirst({ where: { id: body.websiteId, organizationId: ctx.organization.id }, select: { id: true } });
      if (!website) return fail("Website not found", 404);
    }

    const list = await db.keywordList.create({
      data: {
        organizationId: ctx.organization.id,
        websiteId: body.websiteId || null,
        name: body.name.trim(),
        keywords: {
          create: body.items.map((i) => ({
            phrase: i.phrase.trim(),
            volume: i.volume ?? null,
            cpcCents: i.cpcCents ?? null,
            difficulty: i.difficulty ?? null,
            intent: i.intent ?? null,
            provider: i.provider ?? "dataforseo",
            data: JSON.stringify(i.data ?? {}),
            fetchedAt: new Date(),
          })),
        },
      },
      include: { _count: { select: { keywords: true } } },
    });
    return ok({ list });
  });
}
