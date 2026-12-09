import { requireOrg } from "@/lib/auth";
import { db } from "@/lib/db";
import { handle, ok } from "@/lib/http";

export async function GET() {
  return handle(async () => {
    const ctx = await requireOrg();
    const [notifications, unread] = await Promise.all([
      db.notification.findMany({ where: { organizationId: ctx.organization.id }, orderBy: { createdAt: "desc" }, take: 100 }),
      db.notification.count({ where: { organizationId: ctx.organization.id, read: false } }),
    ]);
    return ok({ notifications, unread });
  });
}
