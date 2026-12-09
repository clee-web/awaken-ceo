import { z } from "zod";
import { db } from "@/lib/db";
import { getOrgContext } from "@/lib/auth";
import { fail, handle, ok } from "@/lib/http";

const patchSchema = z.object({
  status: z.enum(["open", "in_progress", "resolved", "ignored"]),
});

export async function PATCH(req: Request, ctxPromise: RouteContext<"/api/audits/[id]/issues/[issueId]">) {
  const { params } = ctxPromise;
  return handle(async () => {
    const ctx = await getOrgContext();
    if (!ctx) return fail("Unauthorized", 401);
    const { id, issueId } = await params;
    const body = patchSchema.parse(await req.json());

    const audit = await db.seoAudit.findFirst({ where: { id, organizationId: ctx.organization.id }, select: { id: true } });
    if (!audit) return fail("Audit not found", 404);

    const issue = await db.seoIssue.findFirst({ where: { id: issueId, auditId: id } });
    if (!issue) return fail("Issue not found", 404);

    const updated = await db.seoIssue.update({ where: { id: issueId }, data: { status: body.status } });
    return ok({ issue: updated });
  });
}
