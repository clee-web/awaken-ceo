import { db } from "@/lib/db";
import { getOrgContext } from "@/lib/auth";
import { fail, handle, ok } from "@/lib/http";

export async function GET(_req: Request, ctxPromise: RouteContext<"/api/ai/conversations/[id]">) {
  const { params } = ctxPromise;
  return handle(async () => {
    const ctx = await getOrgContext();
    if (!ctx) return fail("Unauthorized", 401);
    const { id } = await params;
    const conversation = await db.aiConversation.findFirst({
      where: { id, organizationId: ctx.organization.id },
      include: { messages: { orderBy: { createdAt: "asc" } } },
    });
    if (!conversation) return fail("Conversation not found", 404);
    return ok({ conversation });
  });
}

export async function DELETE(_req: Request, ctxPromise: RouteContext<"/api/ai/conversations/[id]">) {
  const { params } = ctxPromise;
  return handle(async () => {
    const ctx = await getOrgContext();
    if (!ctx) return fail("Unauthorized", 401);
    const { id } = await params;
    const conversation = await db.aiConversation.findFirst({ where: { id, organizationId: ctx.organization.id } });
    if (!conversation) return fail("Conversation not found", 404);
    await db.aiConversation.delete({ where: { id } });
    return ok({ deleted: true });
  });
}
