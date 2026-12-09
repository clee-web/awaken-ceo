import { z } from "zod";
import { db } from "@/lib/db";
import { getOrgContext } from "@/lib/auth";
import { fail, handle, ok } from "@/lib/http";
import { logActivity } from "@/lib/activity";

async function ownedWebsite(id: string, organizationId: string) {
  return db.website.findFirst({ where: { id, organizationId } });
}

export async function PATCH(req: Request, { params }: RouteContext<"/api/websites/[id]">) {
  return handle(async () => {
    const ctx = await getOrgContext();
    if (!ctx) return fail("Unauthorized", 401);
    const { id } = await params;
    const website = await ownedWebsite(id, ctx.organization.id);
    if (!website) return fail("Website not found", 404);
    const body = z.object({ name: z.string().min(2).max(100) }).parse(await req.json());
    const updated = await db.website.update({ where: { id }, data: { name: body.name } });
    await logActivity(ctx.organization.id, ctx.user.id, "website.updated", body.name);
    return ok({ website: updated });
  });
}

export async function DELETE(_req: Request, { params }: RouteContext<"/api/websites/[id]">) {
  return handle(async () => {
    const ctx = await getOrgContext();
    if (!ctx) return fail("Unauthorized", 401);
    if (!["owner", "admin"].includes(ctx.role)) return fail("Only workspace admins can delete websites.", 403);
    const { id } = await params;
    const website = await ownedWebsite(id, ctx.organization.id);
    if (!website) return fail("Website not found", 404);
    await db.website.delete({ where: { id } });
    await logActivity(ctx.organization.id, ctx.user.id, "website.deleted", website.name);
    return ok({ deleted: true });
  });
}
