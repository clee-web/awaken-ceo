import { z } from "zod";
import { db } from "@/lib/db";
import { getOrgContext } from "@/lib/auth";
import { fail, handle, ok } from "@/lib/http";
import { enforceAuditLimit, LimitError } from "@/lib/limits";
import { enqueue } from "@/lib/jobs/queue";
import { logActivity } from "@/lib/activity";

const createSchema = z.object({ websiteId: z.string().min(1) });

export async function GET() {
  return handle(async () => {
    const ctx = await getOrgContext();
    if (!ctx) return fail("Unauthorized", 401);
    const audits = await db.seoAudit.findMany({
      where: { organizationId: ctx.organization.id },
      include: { website: { select: { id: true, name: true, url: true } }, score: true, _count: { select: { issues: true } } },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    return ok({ audits });
  });
}

export async function POST(req: Request) {
  return handle(async () => {
    const ctx = await getOrgContext();
    if (!ctx) return fail("Unauthorized", 401);
    if (!["owner", "admin", "member"].includes(ctx.role)) return fail("You do not have permission to run audits.", 403);
    const { websiteId } = createSchema.parse(await req.json());

    const website = await db.website.findFirst({ where: { id: websiteId, organizationId: ctx.organization.id } });
    if (!website) return fail("Website not found", 404);
    if (website.status !== "verified") {
      return fail("Verify ownership of this website before running an audit.", 409);
    }

    const running = await db.seoAudit.findFirst({
      where: { websiteId, status: { in: ["queued", "crawling", "analyzing"] } },
    });
    if (running) return fail("An audit for this website is already in progress.", 409);

    try {
      await enforceAuditLimit(ctx.organization.id);
    } catch (err) {
      if (err instanceof LimitError) return fail(err.message, 403);
      throw err;
    }

    const audit = await db.seoAudit.create({
      data: { organizationId: ctx.organization.id, websiteId, status: "queued" },
    });
    await enqueue("crawl_audit", { auditId: audit.id }, { organizationId: ctx.organization.id, priority: 2 });
    await logActivity(ctx.organization.id, ctx.user.id, "seo.audit_started", website.name);
    return ok({ audit });
  });
}
