import "server-only";
import { db } from "./db";

export async function logActivity(organizationId: string, actorId: string | null, action: string, detail?: string) {
  await db.activityLog.create({
    data: { organizationId, actorId, action, detail: detail?.slice(0, 1000) },
  });
}

export async function logAudit(organizationId: string | null, actorId: string | null, action: string, target?: string, detail?: string, ip?: string) {
  await db.auditLog.create({
    data: { organizationId, actorId, action, target, detail: detail?.slice(0, 1000), ip },
  });
}
