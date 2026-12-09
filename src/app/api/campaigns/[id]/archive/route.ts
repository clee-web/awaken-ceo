import { db } from "@/lib/db";
import { getOrgContext } from "@/lib/auth";
import { fail, handle, ok } from "@/lib/http";
import { recordStatus } from "@/lib/campaigns/runner";
import { logActivity } from "@/lib/activity";

export async function POST(_req: Request, ctxPromise: RouteContext<"/api/campaigns/[id]/archive">) {
  const { params } = ctxPromise;
  return handle(async () => {
    const ctx = await getOrgContext();
    if (!ctx) return fail("Unauthorized", 401);
    if (!["owner", "admin"].includes(ctx.role)) return fail("Only workspace admins can archive campaigns.", 403);
    const { id } = await params;

    const campaign = await db.campaign.findFirst({ where: { id, organizationId: ctx.organization.id } });
    if (!campaign) return fail("Campaign not found", 404);
    if (campaign.status === "active") return fail("Pause the campaign before archiving it.", 409);
    if (campaign.status === "archived") return ok({ status: "archived" });

    await recordStatus(id, "archived", "Archived by workspace admin");
    await db.campaign.update({ where: { id }, data: { archivedAt: new Date() } });
    await logActivity(ctx.organization.id, ctx.user.id, "campaign.archived", campaign.name);
    return ok({ status: "archived" });
  });
}
