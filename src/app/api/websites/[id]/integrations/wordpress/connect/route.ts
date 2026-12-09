import { z } from "zod";
import { db } from "@/lib/db";
import { getOrgContext } from "@/lib/auth";
import { fail, handle, ok } from "@/lib/http";
import { wpCall, storeWordPressConfig } from "@/lib/integrations/wordpress";
import { logActivity } from "@/lib/activity";

const schema = z.object({
  username: z.string().min(1).max(120),
  appPassword: z.string().min(10).max(200),
});

export async function POST(req: Request, { params }: RouteContext<"/api/websites/[id]/integrations/wordpress/connect">) {
  return handle(async () => {
    const ctx = await getOrgContext();
    if (!ctx) return fail("Unauthorized", 401);
    const { id } = await params;
    const website = await db.website.findFirst({ where: { id, organizationId: ctx.organization.id } });
    if (!website) return fail("Website not found", 404);
    const body = schema.parse(await req.json());

    const check = await wpCall(website.url, { username: body.username, appPassword: body.appPassword }, "/wp/v2/users/me?context=edit");
    if (!check.ok) {
      return fail(`WordPress rejected these credentials (HTTP ${check.status}). Use an Application Password from wp-admin → Users → Profile.`, 422);
    }
    const me = check.data as { name?: string; capabilities?: Record<string, boolean> };
    if (me.capabilities && me.capabilities.edit_posts === false) {
      return fail("This WordPress user cannot edit posts. Grant editor or administrator capability.", 403);
    }
    await db.websiteIntegration.upsert({
      where: { websiteId_kind: { websiteId: id, kind: "wordpress" } },
      create: {
        websiteId: id,
        kind: "wordpress",
        status: "connected",
        config: storeWordPressConfig(website.url, { username: body.username, appPassword: body.appPassword }),
      },
      update: {
        status: "connected",
        config: storeWordPressConfig(website.url, { username: body.username, appPassword: body.appPassword }),
      },
    });
    await logActivity(ctx.organization.id, ctx.user.id, "wordpress.connected", website.name);
    return ok({ connected: true, user: me.name ?? body.username });
  });
}
