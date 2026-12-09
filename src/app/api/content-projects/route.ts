import { z } from "zod";
import { db } from "@/lib/db";
import { getOrgContext } from "@/lib/auth";
import { fail, handle, ok } from "@/lib/http";
import { logActivity } from "@/lib/activity";

const schema = z.object({
  websiteId: z.string().min(1),
  title: z.string().min(2).max(200),
  contentType: z.enum(["blog", "product", "landing", "brief"]).default("blog"),
  body: z.string().min(1).max(200_000),
});

export async function GET() {
  return handle(async () => {
    const ctx = await getOrgContext();
    if (!ctx) return fail("Unauthorized", 401);
    const projects = await db.contentProject.findMany({
      where: { organizationId: ctx.organization.id },
      include: { website: { select: { name: true } } },
      orderBy: { updatedAt: "desc" },
      take: 50,
    });
    return ok({ projects });
  });
}

export async function POST(req: Request) {
  return handle(async () => {
    const ctx = await getOrgContext();
    if (!ctx) return fail("Unauthorized", 401);
    const body = schema.parse(await req.json());
    const website = await db.website.findFirst({ where: { id: body.websiteId, organizationId: ctx.organization.id }, select: { id: true, name: true } });
    if (!website) return fail("Website not found", 404);

    const project = await db.contentProject.create({
      data: {
        organizationId: ctx.organization.id,
        websiteId: body.websiteId,
        title: body.title.trim(),
        contentType: body.contentType,
        body: body.body,
      },
    });
    await logActivity(ctx.organization.id, ctx.user.id, "content.saved", `${project.title} (${website.name})`);
    return ok({ project });
  });
}
