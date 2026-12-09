import { requireOrg } from "@/lib/auth";
import { db } from "@/lib/db";
import { handle, ok } from "@/lib/http";

export async function POST() {
  return handle(async () => {
    const ctx = await requireOrg();
    await db.notification.updateMany({ where: { organizationId: ctx.organization.id, read: false }, data: { read: true } });
    return ok({ ok: true });
  });
}
