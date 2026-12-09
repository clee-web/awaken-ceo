import { db } from "@/lib/db";
import { getOrgContext } from "@/lib/auth";
import { fail, handle, ok } from "@/lib/http";
import { channelMeta } from "@/lib/providers";
import { logActivity } from "@/lib/activity";

export async function POST(_req: Request, ctxPromise: RouteContext<"/api/integrations/[channel]/disconnect">) {
  const { params } = ctxPromise;
  return handle(async () => {
    const ctx = await getOrgContext();
    if (!ctx) return fail("Unauthorized", 401);
    if (!["owner", "admin"].includes(ctx.role)) return fail("Only workspace admins can disconnect provider accounts.", 403);
    const { channel } = await params;

    const meta = channelMeta(channel);
    if (!meta) return fail("Unknown provider", 400);
    if (meta.builtin) return fail(`${meta.name} is built in and cannot be disconnected.`, 400);

    const account = await db.connectedAccount.findUnique({
      where: { organizationId_provider: { organizationId: ctx.organization.id, provider: channel } },
    });
    if (!account) return ok({ status: "disconnected" });

    const running = await db.campaign.count({
      where: { organizationId: ctx.organization.id, channel, status: { in: ["active", "pending_review", "creating"] } },
    });
    if (running > 0) {
      return fail(`Pause your ${running} running ${meta.name} campaign(s) before disconnecting this account.`, 409);
    }

    await db.providerCredential.deleteMany({ where: { connectedAccountId: account.id } });
    await db.connectedAccount.update({
      where: { id: account.id },
      data: { status: "disconnected", accountName: null, lastVerifiedAt: null },
    });
    await logActivity(ctx.organization.id, ctx.user.id, "integration.disconnected", meta.name);
    return ok({ status: "disconnected" });
  });
}
