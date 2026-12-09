import { db } from "@/lib/db";
import { getOrgContext } from "@/lib/auth";
import { fail, handle, ok } from "@/lib/http";

export async function DELETE(_req: Request, ctxPromise: RouteContext<"/api/competitors/[id]">) {
  const { params } = ctxPromise;
  return handle(async () => {
    const ctx = await getOrgContext();
    if (!ctx) return fail("Unauthorized", 401);
    const { id } = await params;
    const competitor = await db.competitor.findFirst({ where: { id, organizationId: ctx.organization.id } });
    if (!competitor) return fail("Competitor not found", 404);
    await db.competitor.delete({ where: { id } });
    return ok({ deleted: true });
  });
}
