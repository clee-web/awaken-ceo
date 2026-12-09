import { z } from "zod";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { fail, handle, ok } from "@/lib/http";
import { logAudit } from "@/lib/activity";

export async function POST(req: Request, { params }: RouteContext<"/api/admin/organizations/[id]/suspend">) {
  return handle(async () => {
    const user = await requireUser();
    if (!user.isAdmin) return fail("Admin access required.", 403);
    const { id } = await params;
    const body = z.object({ suspended: z.boolean() }).parse(await req.json());
    const org = await db.organization.findUnique({ where: { id } });
    if (!org) return fail("Organization not found", 404);

    const updated = await db.organization.update({ where: { id }, data: { suspended: body.suspended } });
    await logAudit(id, user.id, body.suspended ? "admin.organization_suspended" : "admin.organization_unsuspended", org.slug);
    return ok({ organization: { id: updated.id, suspended: updated.suspended } });
  });
}
