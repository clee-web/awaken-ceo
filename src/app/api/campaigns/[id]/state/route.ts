import { z } from "zod";
import { db } from "@/lib/db";
import { getOrgContext } from "@/lib/auth";
import { fail, handle, ok } from "@/lib/http";
import { setCampaignRunningState } from "@/lib/campaigns/runner";
import { ProviderError } from "@/lib/providers/types";
import { logActivity } from "@/lib/activity";

const schema = z.object({ action: z.enum(["pause", "resume"]) });

export async function POST(req: Request, ctxPromise: RouteContext<"/api/campaigns/[id]/state">) {
  const { params } = ctxPromise;
  return handle(async () => {
    const ctx = await getOrgContext();
    if (!ctx) return fail("Unauthorized", 401);
    if (!["owner", "admin", "member"].includes(ctx.role)) return fail("You do not have permission to change campaign state.", 403);
    const { id } = await params;
    const { action } = schema.parse(await req.json());

    const campaign = await db.campaign.findFirst({ where: { id, organizationId: ctx.organization.id } });
    if (!campaign) return fail("Campaign not found", 404);

    try {
      const status = await setCampaignRunningState(id, action);
      await logActivity(ctx.organization.id, ctx.user.id, `campaign.${action}`, campaign.name);
      return ok({ status });
    } catch (err) {
      if (err instanceof ProviderError) return fail(err.message, err.status);
      throw err;
    }
  });
}
