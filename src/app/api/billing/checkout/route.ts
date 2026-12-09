import { z } from "zod";
import { getOrgContext } from "@/lib/auth";
import { fail, handle, ok } from "@/lib/http";
import { createStripeCheckout, stripeConfigured } from "@/lib/billing/stripe";
import { appUrl as appUrlFromEnv } from "@/lib/app-url";

const schema = z.object({ planCode: z.enum(["starter", "pro", "agency"]) });

export async function POST(req: Request) {
  return handle(async () => {
    const ctx = await getOrgContext();
    if (!ctx) return fail("Unauthorized", 401);
    if (!["owner", "admin"].includes(ctx.role)) return fail("Only workspace admins can change the plan.", 403);
    if (!stripeConfigured()) return fail("Card payments are not configured. Set STRIPE_SECRET_KEY on the server.", 503);
    const { planCode } = schema.parse(await req.json());

    try {
      const appUrl = appUrlFromEnv();
      const { url } = await createStripeCheckout({ organizationId: ctx.organization.id, planCode, email: ctx.user.email, appUrl });
      return ok({ url });
    } catch (err) {
      return fail(err instanceof Error ? err.message : "Checkout failed", 502);
    }
  });
}
