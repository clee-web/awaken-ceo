import { z } from "zod";
import { db } from "@/lib/db";
import { getOrgContext } from "@/lib/auth";
import { fail, handle, ok } from "@/lib/http";

const patchSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  landingPage: z.string().min(1).max(500).optional(),
  dailyBudget: z.number().positive().max(1_000_000).optional(),
  totalBudget: z.number().positive().max(100_000_000).optional(),
  startDate: z.string().nullable().optional(),
  endDate: z.string().nullable().optional(),
});

export async function PATCH(req: Request, ctxPromise: RouteContext<"/api/campaigns/[id]">) {
  const { params } = ctxPromise;
  return handle(async () => {
    const ctx = await getOrgContext();
    if (!ctx) return fail("Unauthorized", 401);
    if (!["owner", "admin", "member"].includes(ctx.role)) return fail("You do not have permission to edit campaigns.", 403);
    const { id } = await params;
    const body = patchSchema.parse(await req.json());

    const campaign = await db.campaign.findFirst({ where: { id, organizationId: ctx.organization.id }, include: { budget: true } });
    if (!campaign) return fail("Campaign not found", 404);
    if (!["draft", "failed", "rejected"].includes(campaign.status)) {
      return fail("Only draft or failed campaigns can be edited.", 409);
    }

    const daily = body.dailyBudget !== undefined ? Math.round(body.dailyBudget * 100) : campaign.budget?.dailyCents;
    const total = body.totalBudget !== undefined ? Math.round(body.totalBudget * 100) : campaign.budget?.totalCents;
    if (daily !== undefined && total !== undefined && total < daily) return fail("Total budget must be at least the daily budget.", 400);

    const updated = await db.campaign.update({
      where: { id },
      data: {
        ...(body.name ? { name: body.name.trim() } : {}),
        ...(body.landingPage ? { landingPage: body.landingPage.trim() } : {}),
        ...(body.startDate !== undefined ? { startDate: body.startDate ? new Date(body.startDate) : null } : {}),
        ...(body.endDate !== undefined ? { endDate: body.endDate ? new Date(body.endDate) : null } : {}),
        ...(daily !== undefined || total !== undefined
          ? { budget: { upsert: { create: { dailyCents: daily ?? 0, totalCents: total ?? daily ?? 0 }, update: { dailyCents: daily, totalCents: total } } } }
          : {}),
      },
    });
    return ok({ campaign: updated });
  });
}
