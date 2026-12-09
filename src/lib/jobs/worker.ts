import "server-only";
import { claimNextJob, completeJob, failJob, enqueue } from "./queue";
import { runJob } from "./handlers";
import { db } from "../db";

let started = false;
let busy = false;
let lastMaintenance = 0;

async function ensureRecurringSync() {
  if (Date.now() - lastMaintenance < 15 * 60_000) return;
  lastMaintenance = Date.now();
  const campaigns = await db.campaign.findMany({
    where: { providerCampaignId: { not: null }, status: { in: ["active", "paused", "scheduled"] } },
    select: { id: true, organizationId: true },
    take: 50,
  });
  for (const c of campaigns) {
    const existing = await db.job.findFirst({
      where: { type: "campaign_sync", status: { in: ["queued", "running"] }, payload: { contains: c.id } },
    });
    if (!existing) await enqueue("campaign_sync", { campaignId: c.id }, { organizationId: c.organizationId, priority: 8 });
  }
}

async function tick() {
  if (busy) return;
  busy = true;
  try {
    await ensureRecurringSync();
    for (let i = 0; i < 3; i++) {
      const job = await claimNextJob();
      if (!job) break;
      try {
        const result = await runJob(job);
        await completeJob(job.id, result);
      } catch (err) {
        await failJob(job.id, err instanceof Error ? err.message : "Job failed");
      }
    }
  } catch (err) {
    console.error("[worker] tick error", err);
  } finally {
    busy = false;
  }
}

export function startWorker() {
  if (started) return;
  started = true;
  setInterval(tick, 2000).unref?.();
  console.log("[worker] background job worker started");
}
