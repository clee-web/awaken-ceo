import { z } from "zod";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { fail, handle, ok } from "@/lib/http";
import { logAudit } from "@/lib/activity";

export async function POST(req: Request, { params }: RouteContext<"/api/admin/users/[id]/suspend">) {
  return handle(async () => {
    const actor = await requireUser();
    if (!actor.isAdmin) return fail("Admin access required.", 403);
    const { id } = await params;
    if (id === actor.id) return fail("You cannot suspend your own account.", 403);
    const body = z.object({ suspended: z.boolean() }).parse(await req.json());
    const target = await db.user.findUnique({ where: { id } });
    if (!target) return fail("User not found", 404);

    const updated = await db.user.update({ where: { id }, data: { suspended: body.suspended } });
    if (body.suspended) await db.session.deleteMany({ where: { userId: id } });
    await logAudit(null, actor.id, body.suspended ? "admin.user_suspended" : "admin.user_unsuspended", target.email);
    return ok({ user: { id: updated.id, suspended: updated.suspended } });
  });
}
