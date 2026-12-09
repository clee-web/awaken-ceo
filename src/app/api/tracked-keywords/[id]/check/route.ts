import { db } from "@/lib/db";
import { getOrgContext } from "@/lib/auth";
import { fail, handle, ok } from "@/lib/http";
import { enqueue } from "@/lib/jobs/queue";

export async function POST(_req: Request, ctxPromise: RouteContext<"/api/tracked-keywords/[id]/check">) {
  const { params } = ctxPromise;
  return handle(async () => {
    const ctx = await getOrgContext();
    if (!ctx) return fail("Unauthorized", 401);
    const { id } = await params;
    const keyword = await db.trackedKeyword.findFirst({ where: { id, organizationId: ctx.organization.id } });
    if (!keyword) return fail("Keyword not found", 404);
    if (!keyword.enabled) return fail("This keyword is disabled. Enable it before checking ranks.", 409);

    const jobId = await enqueue("rank_check", { keywordId: id }, { organizationId: ctx.organization.id, priority: 4 });
    return ok({ queued: true, jobId });
  });
}
