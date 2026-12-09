export type PlanCode = "free" | "starter" | "pro" | "agency";

export type PlanDef = {
  code: PlanCode;
  name: string;
  priceCents: number;
  currency: string;
  maxWebsites: number;
  maxAuditsPerMonth: number;
  maxTrackedKeywords: number;
  maxTeamMembers: number;
  maxCampaigns: number;
  aiCreditsPerMonth: number;
  features: string[];
  stripePriceId?: string;
};

export const PLANS: Record<PlanCode, PlanDef> = {
  free: {
    code: "free",
    name: "Free",
    priceCents: 0,
    currency: "usd",
    maxWebsites: 1,
    maxAuditsPerMonth: 3,
    maxTrackedKeywords: 10,
    maxTeamMembers: 1,
    maxCampaigns: 1,
    aiCreditsPerMonth: 10,
    features: ["1 website", "3 SEO audits / month", "Basic tracking", "10 tracked keywords"],
  },
  starter: {
    code: "starter",
    name: "Starter",
    priceCents: 2900,
    currency: "usd",
    maxWebsites: 3,
    maxAuditsPerMonth: 20,
    maxTrackedKeywords: 100,
    maxTeamMembers: 3,
    maxCampaigns: 5,
    aiCreditsPerMonth: 100,
    features: ["3 websites", "20 audits / month", "Keyword research", "Campaign management", "100 tracked keywords"],
  },
  pro: {
    code: "pro",
    name: "Pro",
    priceCents: 7900,
    currency: "usd",
    maxWebsites: 10,
    maxAuditsPerMonth: 100,
    maxTrackedKeywords: 1000,
    maxTeamMembers: 10,
    maxCampaigns: 25,
    aiCreditsPerMonth: 500,
    features: ["10 websites", "Advanced SEO & performance", "Campaign analytics", "AI optimization", "Rank tracking"],
  },
  agency: {
    code: "agency",
    name: "Agency",
    priceCents: 19900,
    currency: "usd",
    maxWebsites: 50,
    maxAuditsPerMonth: 500,
    maxTrackedKeywords: 10000,
    maxTeamMembers: 50,
    maxCampaigns: 200,
    aiCreditsPerMonth: 2000,
    features: ["50 websites", "Client management & team access", "White-label reporting", "Advanced integrations"],
  },
};

export const PLAN_ORDER: PlanCode[] = ["free", "starter", "pro", "agency"];

export function planFor(planId: string | null | undefined): PlanDef {
  if (planId && planId in PLANS) return PLANS[planId as PlanCode];
  return PLANS.free;
}

export function currentPeriod(): string {
  return new Date().toISOString().slice(0, 7);
}
