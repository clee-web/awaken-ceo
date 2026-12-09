import { handleStripeEvent, verifyStripeSignature } from "@/lib/billing/stripe";
import { fail } from "@/lib/http";

export async function POST(req: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) return fail("Stripe webhook secret is not configured.", 503);
  const raw = await req.text();
  if (!verifyStripeSignature(raw, req.headers.get("stripe-signature"), secret)) {
    return fail("Invalid Stripe signature", 400);
  }
  try {
    const result = await handleStripeEvent(raw);
    return Response.json({ received: true, ...result });
  } catch {
    return fail("Webhook processing failed", 500);
  }
}
