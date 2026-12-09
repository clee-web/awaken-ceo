import { PrismaClient } from "@prisma/client";
import { PLANS } from "../src/lib/plans";

const prisma = new PrismaClient();

async function main() {
  for (const plan of Object.values(PLANS)) {
    await prisma.subscriptionPlan.upsert({
      where: { code: plan.code },
      create: {
        code: plan.code,
        name: plan.name,
        priceCents: plan.priceCents,
        currency: "USD",
        interval: "month",
        maxWebsites: plan.maxWebsites,
        maxAuditsPerMonth: plan.maxAuditsPerMonth,
        maxTrackedKeywords: plan.maxTrackedKeywords,
        maxTeamMembers: plan.maxTeamMembers,
        maxCampaigns: plan.maxCampaigns,
        aiCreditsPerMonth: plan.aiCreditsPerMonth,
        features: JSON.stringify(plan.features),
      },
      update: {
        name: plan.name,
        priceCents: plan.priceCents,
        maxWebsites: plan.maxWebsites,
        maxAuditsPerMonth: plan.maxAuditsPerMonth,
        maxTrackedKeywords: plan.maxTrackedKeywords,
        maxTeamMembers: plan.maxTeamMembers,
        maxCampaigns: plan.maxCampaigns,
        aiCreditsPerMonth: plan.aiCreditsPerMonth,
        features: JSON.stringify(plan.features),
      },
    });
  }
  console.log("Seeded subscription plans:", Object.keys(PLANS).join(", "));
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
