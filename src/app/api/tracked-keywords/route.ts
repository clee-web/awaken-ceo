import { z } from "zod";
import { db } from "@/lib/db";
import { getOrgContext } from "@/lib/auth";
import { fail, handle, ok } from "@/lib/http";
import { enforceKeywordLimit, LimitError } from "@/lib/limits";
import { enqueue } from "@/lib/jobs/queue";
import { logActivity } from "@/lib/activity";

const schema = z.object({
  websiteId: z.string().min(1),
  phrase: z.string().min(2).max(120),
  country: z.string().length(2).default("US"),
  location: z.string().max(120).optional(),
  device: z.enum(["desktop", "mobile"]).default("desktop"),
});

export async function GET() {
  return handle(async () => {
    const ctx = await getOrgContext();
    if (!ctx) return fail("Unauthorized", 401);
    const keywords = await db.trackedKeyword.findMany({
      where: { organizationId: ctx.organization.id },
      include: { history: { orderBy: { checkedAt: "desc" }, take: 1 }, website: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
    });
    return ok({ keywords });
  });
}

export async function POST(req: Request) {
  return handle(async () => {
    const ctx = await getOrgContext();
    if (!ctx) return fail("Unauthorized", 401);
    if (!["owner", "admin", "member"].includes(ctx.role)) return fail("You do not have permission to track keywords.", 403);
    const body = schema.parse(await req.json());

    const website = await db.website.findFirst({ where: { id: body.websiteId, organizationId: ctx.organization.id }, select: { id: true } });
    if (!website) return fail("Website not found", 404);

    try {
      await enforceKeywordLimit(ctx.organization.id);
    } catch (err) {
      if (err instanceof LimitError) return fail(err.message, 403);
      throw err;
    }

    const existing = await db.trackedKeyword.findUnique({
      where: { websiteId_phrase_country_device: { websiteId: body.websiteId, phrase: body.phrase.trim(), country: body.country.toUpperCase(), device: body.device } },
    });
    if (existing) return fail("This keyword is already tracked for this website, country and device.", 409);

    const keyword = await db.trackedKeyword.create({
      data: {
        organizationId: ctx.organization.id,
        websiteId: body.websiteId,
        phrase: body.phrase.trim(),
        country: body.country.toUpperCase(),
        location: body.location || null,
        device: body.device,
      },
    });
    await enqueue("rank_check", { keywordId: keyword.id }, { organizationId: ctx.organization.id, priority: 5 });
    await logActivity(ctx.organization.id, ctx.user.id, "keyword.tracked", keyword.phrase);
    return ok({ keyword });
  });
}
