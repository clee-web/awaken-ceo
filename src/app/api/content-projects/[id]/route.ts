import { z } from "zod";
import { db } from "@/lib/db";
import { getOrgContext } from "@/lib/auth";
import { fail, handle, ok } from "@/lib/http";

const schema = z.object({
  title: z.string().min(2).max(200).optional(),
  body: z.string().min(1).max(200_000).optional(),
  status: z.enum(["draft", "approved"]).optional(),
});

export async function PATCH(req: Request, ctxPromise: RouteContext<"/api/content-projects/[id]">) {
  const { params } = ctxPromise;
  return handle(async () => {
    const ctx = await getOrgContext();
    if (!ctx) return fail("Unauthorized", 401);
    const { id } = await params;
    const body = schema.parse(await req.json());
    const project = await db.contentProject.findFirst({ where: { id, organizationId: ctx.organization.id } });
    if (!project) return fail("Content project not found", 404);

    const updated = await db.contentProject.update({
      where: { id },
      data: {
        ...(body.title ? { title: body.title.trim() } : {}),
        ...(body.body ? { body: body.body } : {}),
        ...(body.status ? { status: body.status } : {}),
      },
    });
    return ok({ project: updated });
  });
}

export async function DELETE(_req: Request, ctxPromise: RouteContext<"/api/content-projects/[id]">) {
  const { params } = ctxPromise;
  return handle(async () => {
    const ctx = await getOrgContext();
    if (!ctx) return fail("Unauthorized", 401);
    const { id } = await params;
    const project = await db.contentProject.findFirst({ where: { id, organizationId: ctx.organization.id } });
    if (!project) return fail("Content project not found", 404);
    await db.contentProject.delete({ where: { id } });
    return ok({ deleted: true });
  });
}
