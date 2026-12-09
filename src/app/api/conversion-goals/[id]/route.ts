import { z } from "zod";
import { db } from "@/lib/db";
import { getOrgContext } from "@/lib/auth";
import { fail, handle, ok } from "@/lib/http";

export async function PATCH(req: Request, { params }: RouteContext<"/api/conversion-goals/[id]">) {
  return handle(async () => {
    const ctx = await getOrgContext();
    if (!ctx) return fail("Unauthorized", 401);
    const { id } = await params;
    const goal = await db.conversionGoal.findFirst({ where: { id, organizationId: ctx.organization.id } });
    if (!goal) return fail("Goal not found", 404);
    const body = z.object({ active: z.boolean().optional(), name: z.string().min(2).max(100).optional() }).parse(await req.json());
    const updated = await db.conversionGoal.update({ where: { id }, data: body });
    return ok({ goal: updated });
  });
}

export async function DELETE(_req: Request, { params }: RouteContext<"/api/conversion-goals/[id]">) {
  return handle(async () => {
    const ctx = await getOrgContext();
    if (!ctx) return fail("Unauthorized", 401);
    const { id } = await params;
    const goal = await db.conversionGoal.findFirst({ where: { id, organizationId: ctx.organization.id } });
    if (!goal) return fail("Goal not found", 404);
    await db.conversionGoal.delete({ where: { id } });
    return ok({ deleted: true });
  });
}
