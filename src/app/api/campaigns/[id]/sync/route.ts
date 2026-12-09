import { db } from "@/lib/db";
import { getOrgContext } from "@/lib/auth";
import { fail, handle, ok } from "@/lib/http";
import { enqueue } from "@/lib/jobs/queue";
import { syncCampaign } from "@/lib/campaigns/runner";
import { ProviderError } from "@/lib/providers/types";

export async function POST(_req: Request, ctxPromise: RouteContext<"/api/campaigns/[id]/sync">) {
  const { params } = ctxPromise;
  return handle(async () => {
    const ctx = await getOrgContext();
    if (!ctx) return fail("Unauthorized", 401);
    const { id } = await params;

    const campaign = await db.campaign.findFirst({ where: { id, organizationId: ctx.organization.id } });
    if (!campaign) return fail("Campaign not found", 404);
    if (!campaign.providerCampaignId) return fail("This campaign has not been launched with a provider yet.", 409);

    if (campaign.channel === "referral") {
      const result = await syncCampaign(id);
      return ok({ synced: true, ...result });
    }
    try {
      const jobId = await enqueue("campaign_sync", { campaignId: id }, { organizationId: ctx.organization.id, priority: 4 });
      return ok({ queued: true, jobId });
    } catch (err) {
      if (err instanceof ProviderError) return fail(err.message, err.status);
      throw err;
    }
  });
}
