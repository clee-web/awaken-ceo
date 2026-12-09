import { db } from "@/lib/db";
import { getOrgContext } from "@/lib/auth";
import { fail, handle, ok } from "@/lib/http";
import { launchCampaign } from "@/lib/campaigns/runner";
import { ProviderError } from "@/lib/providers/types";
import { logActivity } from "@/lib/activity";

export async function POST(_req: Request, ctxPromise: RouteContext<"/api/campaigns/[id]/launch">) {
  const { params } = ctxPromise;
  return handle(async () => {
    const ctx = await getOrgContext();
    if (!ctx) return fail("Unauthorized", 401);
    if (!["owner", "admin", "member"].includes(ctx.role)) return fail("You do not have permission to launch campaigns.", 403);
    const { id } = await params;

    const campaign = await db.campaign.findFirst({ where: { id, organizationId: ctx.organization.id } });
    if (!campaign) return fail("Campaign not found", 404);

    try {
      const result = await launchCampaign(id);
      await logActivity(ctx.organization.id, ctx.user.id, "campaign.launched", `${campaign.name} → ${result.status}`);
      return ok(result);
    } catch (err) {
      if (err instanceof ProviderError) return fail(err.message, err.status);
      throw err;
    }
  });
}
