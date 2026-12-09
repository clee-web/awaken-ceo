import "server-only";
import { db } from "../db";

export type JobType =
  | "crawl_audit"
  | "pagespeed"
  | "campaign_sync"
  | "rank_check"
  | "report_generate"
  | "backlink_sync"
  | "subscription_check"
  | "keyword_refresh";

export async function enqueue(
  type: JobType,
  payload: Record<string, unknown>,
  opts: { organizationId?: string; priority?: number; runAt?: Date; maxAttempts?: number } = {}
): Promise<string> {
  const job = await db.job.create({
    data: {
      type,
      payload: JSON.stringify(payload),
      organizationId: opts.organizationId,
      priority: opts.priority ?? 5,
      runAt: opts.runAt ?? new Date(),
      maxAttempts: opts.maxAttempts ?? 3,
    },
  });
  return job.id;
}

export async function claimNextJob() {
  for (let i = 0; i < 3; i++) {
    const candidate = await db.job.findFirst({
      where: { status: "queued", runAt: { lte: new Date() } },
      orderBy: [{ priority: "asc" }, { runAt: "asc" }],
    });
    if (!candidate) return null;
    const claimed = await db.job.updateMany({
      where: { id: candidate.id, status: "queued" },
      data: { status: "running", startedAt: new Date(), attempts: { increment: 1 } },
    });
    if (claimed.count === 1) {
      return db.job.findUnique({ where: { id: candidate.id } });
    }
  }
  return null;
}

export async function completeJob(id: string, result: unknown) {
  await db.job.update({
    where: { id },
    data: {
      status: "completed",
      completedAt: new Date(),
      result: JSON.stringify(result ?? {}).slice(0, 20000),
    },
  });
}

export async function failJob(id: string, error: string) {
  const job = await db.job.findUnique({ where: { id } });
  if (!job) return;
  const dead = job.attempts >= job.maxAttempts;
  const backoffMs = Math.min(60_000 * Math.pow(2, job.attempts), 15 * 60_000);
  await db.job.update({
    where: { id },
    data: {
      status: dead ? "dead" : "queued",
      error: error.slice(0, 2000),
      runAt: dead ? job.runAt : new Date(Date.now() + backoffMs),
      completedAt: dead ? new Date() : null,
    },
  });
}

export async function recentJobs(limit = 50) {
  return db.job.findMany({ orderBy: { createdAt: "desc" }, take: limit });
}
