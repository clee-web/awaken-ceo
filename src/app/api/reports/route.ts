import { z } from "zod";
import { db } from "@/lib/db";
import { getOrgContext } from "@/lib/auth";
import { fail, handle, ok } from "@/lib/http";
import { enqueue } from "@/lib/jobs/queue";
import { logActivity } from "@/lib/activity";

const schema = z.object({
  websiteId: z.string().nullable().optional(),
  kind: z.enum(["seo", "campaign", "traffic", "full"]),
  title: z.string().min(2).max(160),
});

export async function GET() {
  return handle(async () => {
    const ctx = await getOrgContext();
    if (!ctx) return fail("Unauthorized", 401);
    const reports = await db.report.findMany({
      where: { organizationId: ctx.organization.id },
      include: { website: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    return ok({ reports });
  });
}

export async function POST(req: Request) {
  return handle(async () => {
    const ctx = await getOrgContext();
    if (!ctx) return fail("Unauthorized", 401);
    const body = schema.parse(await req.json());

    if (body.websiteId) {
      const website = await db.website.findFirst({ where: { id: body.websiteId, organizationId: ctx.organization.id }, select: { id: true } });
      if (!website) return fail("Website not found", 404);
    }
    if (body.kind === "traffic" && !body.websiteId) return fail("Traffic reports need a website.", 400);

    const report = await db.report.create({
      data: {
        organizationId: ctx.organization.id,
        websiteId: body.websiteId || null,
        kind: body.kind,
        title: body.title.trim(),
        status: "queued",
      },
    });
    await enqueue("report_generate", { reportId: report.id }, { organizationId: ctx.organization.id, priority: 5 });
    await logActivity(ctx.organization.id, ctx.user.id, "report.created", `${report.title} (${report.kind})`);
    return ok({ report });
  });
}
