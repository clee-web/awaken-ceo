import { z } from "zod";
import { getOrgContext } from "@/lib/auth";
import { fail, handle, ok } from "@/lib/http";
import { createStripeTopUp, stripeConfigured } from "@/lib/billing/stripe";
import { initiateMpesaTopUp, mpesaConfigured } from "@/lib/billing/mpesa";
import { appUrl as appUrlFromEnv } from "@/lib/app-url";

const schema = z.object({
  provider: z.enum(["stripe", "mpesa"]),
  amount: z.number().positive().max(1_000_000),
  phone: z.string().max(20).optional(),
});

export async function POST(req: Request) {
  return handle(async () => {
    const ctx = await getOrgContext();
    if (!ctx) return fail("Unauthorized", 401);
    if (!["owner", "admin"].includes(ctx.role)) return fail("Only workspace admins can top up the wallet.", 403);
    const body = schema.parse(await req.json());
    const appUrl = appUrlFromEnv();

    if (body.provider === "stripe") {
      if (!stripeConfigured()) return fail("Stripe is not configured. Set STRIPE_SECRET_KEY.", 503);
      try {
        const { url } = await createStripeTopUp({
          organizationId: ctx.organization.id,
          amountCents: Math.round(body.amount * 100),
          email: ctx.user.email,
          appUrl,
        });
        return ok({ url });
      } catch (err) {
        return fail(err instanceof Error ? err.message : "Top-up failed", 502);
      }
    }

    if (!mpesaConfigured()) {
      return fail("M-Pesa is not configured. Set the MPESA_* environment variables to enable STK push.", 503);
    }
    if (!body.phone) return fail("Enter the M-Pesa phone number.", 400);
    try {
      const result = await initiateMpesaTopUp({
        organizationId: ctx.organization.id,
        phone: body.phone,
        amountKes: Math.round(body.amount),
        appUrl,
      });
      return ok({ ...result, pending: true, message: `${result.message} Your wallet is credited only after Safaricom confirms the payment.` });
    } catch (err) {
      return fail(err instanceof Error ? err.message : "M-Pesa request failed", 502);
    }
  });
}
