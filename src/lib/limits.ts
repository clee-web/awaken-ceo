import "server-only";
import { db } from "./db";
import { planFor, currentPeriod, type PlanDef } from "./plans";

export class LimitError extends Error {
  status = 403;
  constructor(message: string) {
    super(message);
  }
}

export async function getPlanForOrg(organizationId: string): Promise<PlanDef> {
  const org = await db.organization.findUnique({
    where: { id: organizationId },
    select: { planId: true, subscription: { select: { status: true, planId: true } } },
  });
  const sub = org?.subscription;
  const planId = sub && sub.status === "active" ? sub.planId : org?.planId;
  return planFor(planId);
}

async function usage(organizationId: string, metric: string): Promise<number> {
  const agg = await db.usageRecord.aggregate({
    where: { organizationId, metric, period: currentPeriod() },
    _sum: { amount: true },
  });
  return agg._sum.amount ?? 0;
}

export async function recordUsage(organizationId: string, metric: string, amount = 1) {
  await db.usageRecord.create({
    data: { organizationId, metric, amount, period: currentPeriod() },
  });
}

export async function enforceWebsiteLimit(organizationId: string) {
  const plan = await getPlanForOrg(organizationId);
  const count = await db.website.count({ where: { organizationId } });
  if (count >= plan.maxWebsites) {
    throw new LimitError(`Plan limit reached: ${plan.name} allows ${plan.maxWebsites} website(s). Upgrade to add more.`);
  }
}

export async function enforceAuditLimit(organizationId: string) {
  const plan = await getPlanForOrg(organizationId);
  const used = await usage(organizationId, "audit");
  if (used >= plan.maxAuditsPerMonth) {
    throw new LimitError(`Plan limit reached: ${plan.name} allows ${plan.maxAuditsPerMonth} audit(s) per month.`);
  }
}

export async function enforceKeywordLimit(organizationId: string) {
  const plan = await getPlanForOrg(organizationId);
  const count = await db.trackedKeyword.count({ where: { organizationId } });
  if (count >= plan.maxTrackedKeywords) {
    throw new LimitError(`Plan limit reached: ${plan.name} allows ${plan.maxTrackedKeywords} tracked keyword(s).`);
  }
}

export async function enforceCampaignLimit(organizationId: string) {
  const plan = await getPlanForOrg(organizationId);
  const count = await db.campaign.count({
    where: { organizationId, status: { notIn: ["archived", "completed"] } },
  });
  if (count >= plan.maxCampaigns) {
    throw new LimitError(`Plan limit reached: ${plan.name} allows ${plan.maxCampaigns} active campaign(s).`);
  }
}

export async function enforceAiLimit(organizationId: string) {
  const plan = await getPlanForOrg(organizationId);
  const used = await usage(organizationId, "ai_generation");
  if (used >= plan.aiCreditsPerMonth) {
    throw new LimitError(`AI credit limit reached for the ${plan.name} plan (${plan.aiCreditsPerMonth}/month).`);
  }
}

export async function enforceTeamLimit(organizationId: string) {
  const plan = await getPlanForOrg(organizationId);
  const count = await db.organizationMember.count({ where: { organizationId } });
  if (count >= plan.maxTeamMembers) {
    throw new LimitError(`Plan limit reached: ${plan.name} allows ${plan.maxTeamMembers} team member(s).`);
  }
}
