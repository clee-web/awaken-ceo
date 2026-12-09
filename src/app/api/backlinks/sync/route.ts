import { db } from "@/lib/db";
import { getOrgContext } from "@/lib/auth";
import { fail, handle, ok } from "@/lib/http";
import { enqueue } from "@/lib/jobs/queue";
import { dataForSeoConfigured } from "@/lib/integrations/keywords";

export async function POST(req: Request) {
  return handle(async () => {
    const ctx = await getOrgContext();
    if (!ctx) return fail("Unauthorized", 401);
    const body = (await req.json().catch(() => ({}))) as { websiteId?: string };
    if (!body.websiteId) return fail("websiteId is required", 400);

    const website = await db.website.findFirst({ where: { id: body.websiteId, organizationId: ctx.organization.id }, select: { id: true } });
    if (!website) return fail("Website not found", 404);
    if (!dataForSeoConfigured()) {
      return fail("Backlink data requires DataForSEO. Set DATAFORSEO_LOGIN and DATAFORSEO_PASSWORD to enable real backlink records.", 503);
    }

    const recent = await db.job.findFirst({
      where: { type: "backlink_sync", organizationId: ctx.organization.id, status: "queued", payload: { contains: body.websiteId } },
    });
    if (recent) return ok({ queued: true, jobId: recent.id, message: "A backlink sync is already queued." });

    const jobId = await enqueue("backlink_sync", { websiteId: body.websiteId }, { organizationId: ctx.organization.id, priority: 5 });
    return ok({ queued: true, jobId });
  });
}
