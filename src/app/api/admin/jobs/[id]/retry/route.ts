import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { fail, handle, ok } from "@/lib/http";
import { enqueue, type JobType } from "@/lib/jobs/queue";
import { logAudit } from "@/lib/activity";

export async function POST(_req: Request, { params }: RouteContext<"/api/admin/jobs/[id]/retry">) {
  return handle(async () => {
    const user = await requireUser();
    if (!user.isAdmin) return fail("Admin access required.", 403);
    const { id } = await params;
    const job = await db.job.findUnique({ where: { id } });
    if (!job) return fail("Job not found", 404);
    if (job.status !== "failed" && job.status !== "dead") return fail("Only failed or dead jobs can be retried.", 409);

    const payload = JSON.parse(job.payload || "{}") as Record<string, unknown>;
    const newJobId = await enqueue(job.type as JobType, payload, {
      organizationId: job.organizationId ?? undefined,
      priority: job.priority,
      maxAttempts: job.maxAttempts,
    });
    await db.job.update({ where: { id: job.id }, data: { status: "dead", error: `Retried as ${newJobId}` } });
    await logAudit(job.organizationId, user.id, "admin.job_retried", job.id, `→ ${newJobId}`);
    return ok({ jobId: newJobId });
  });
}
