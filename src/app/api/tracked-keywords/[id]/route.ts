import { db } from "@/lib/db";
import { getOrgContext } from "@/lib/auth";
import { fail, handle, ok } from "@/lib/http";

export async function DELETE(_req: Request, ctxPromise: RouteContext<"/api/tracked-keywords/[id]">) {
  const { params } = ctxPromise;
  return handle(async () => {
    const ctx = await getOrgContext();
    if (!ctx) return fail("Unauthorized", 401);
    const { id } = await params;
    const keyword = await db.trackedKeyword.findFirst({ where: { id, organizationId: ctx.organization.id } });
    if (!keyword) return fail("Keyword not found", 404);
    await db.trackedKeyword.delete({ where: { id } });
    return ok({ deleted: true });
  });
}
