import { z } from "zod";
import { db } from "@/lib/db";
import { requireOrg } from "@/lib/auth";
import { fail, handle, ok } from "@/lib/http";
import { PLANS } from "@/lib/plans";
import { logActivity } from "@/lib/activity";

const schema = z.object({ planCode: z.enum(["free", "starter", "pro", "agency"]) });

export async function POST(req: Request) {
  return handle(async () => {
    if (process.env.NODE_ENV === "production") return fail("Not available in production.", 404);
    const ctx = await requireOrg();
    if (ctx.role !== "owner") return fail("Only the workspace owner can switch plans in development.", 403);
    const { planCode } = schema.parse(await req.json());
    const plan = PLANS[planCode];
    const periodEnd = new Date(Date.now() + 30 * 86400_000);

    await db.$transaction([
      db.organization.update({ where: { id: ctx.organization.id }, data: { planId: planCode } }),
      db.subscription.upsert({
        where: { organizationId: ctx.organization.id },
        create: {
          organizationId: ctx.organization.id,
          planId: planCode,
          provider: "none",
          status: "active",
          currentPeriodEnd: periodEnd,
        },
        update: { planId: planCode, provider: "none", providerSubId: null, status: "active", currentPeriodEnd: periodEnd },
      }),
    ]);
    // No invoice or transaction is written: this is a local testing switch, never a payment.
    await logActivity(ctx.organization.id, ctx.user.id, "dev.plan_changed", `Plan set to ${plan.name} (local testing, no payment recorded)`);
    return ok({ plan: planCode, name: plan.name });
  });
}
