import "server-only";
import crypto from "node:crypto";
import { db } from "../db";
import { PLANS, type PlanCode } from "../plans";
import { timingSafeEqual } from "../crypto";

export function stripeConfigured(): boolean {
  return !!process.env.STRIPE_SECRET_KEY;
}

export async function createStripeCheckout(opts: {
  organizationId: string;
  planCode: PlanCode;
  email: string;
  appUrl: string;
}): Promise<{ url: string }> {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("Stripe is not configured. Set STRIPE_SECRET_KEY to enable card payments.");
  const plan = PLANS[opts.planCode];
  if (!plan || plan.priceCents <= 0) throw new Error("Select a paid plan to check out.");
  const body = new URLSearchParams({
    mode: "subscription",
    "line_items[0][quantity]": "1",
    "line_items[0][price_data][currency]": plan.currency.toLowerCase(),
    "line_items[0][price_data][unit_amount]": String(plan.priceCents),
    "line_items[0][price_data][recurring][interval]": "month",
    "line_items[0][price_data][product_data][name]": `Awaken Traffic & SEO — ${plan.name}`,
    success_url: `${opts.appUrl}/billing?checkout=success`,
    cancel_url: `${opts.appUrl}/billing?checkout=cancelled`,
    customer_email: opts.email,
    "metadata[organizationId]": opts.organizationId,
    "metadata[planId]": opts.planCode,
    "subscription_data[metadata][organizationId]": opts.organizationId,
    "subscription_data[metadata][planId]": opts.planCode,
  });
  const res = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/x-www-form-urlencoded" },
    body,
    signal: AbortSignal.timeout(30_000),
  });
  const json = (await res.json().catch(() => ({}))) as { url?: string; error?: { message?: string } };
  if (!res.ok || !json.url) throw new Error(`Stripe checkout error: ${json.error?.message ?? `HTTP ${res.status}`}`);
  return { url: json.url };
}

export async function createStripeTopUp(opts: {
  organizationId: string;
  amountCents: number;
  email: string;
  appUrl: string;
}): Promise<{ url: string }> {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("Stripe is not configured. Set STRIPE_SECRET_KEY to enable card payments.");
  if (!Number.isInteger(opts.amountCents) || opts.amountCents < 500) throw new Error("Minimum top-up is $5.00.");
  if (opts.amountCents > 5_000_000) throw new Error("Maximum single top-up is $50,000.00.");
  const body = new URLSearchParams({
    mode: "payment",
    "line_items[0][quantity]": "1",
    "line_items[0][price_data][currency]": "usd",
    "line_items[0][price_data][unit_amount]": String(opts.amountCents),
    "line_items[0][price_data][product_data][name]": "Awaken wallet top-up",
    success_url: `${opts.appUrl}/billing?topup=success`,
    cancel_url: `${opts.appUrl}/billing?topup=cancelled`,
    customer_email: opts.email,
    "metadata[kind]": "wallet_topup",
    "metadata[organizationId]": opts.organizationId,
  });
  const res = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/x-www-form-urlencoded" },
    body,
    signal: AbortSignal.timeout(30_000),
  });
  const json = (await res.json().catch(() => ({}))) as { url?: string; error?: { message?: string } };
  if (!res.ok || !json.url) throw new Error(`Stripe checkout error: ${json.error?.message ?? `HTTP ${res.status}`}`);
  return { url: json.url };
}

export function verifyStripeSignature(rawBody: string, header: string | null, secret: string): boolean {
  if (!header) return false;
  const parts = header.split(",").map((p) => p.trim().split("="));
  const timestamp = parts.find(([k]) => k === "t")?.[1];
  const signatures = parts.filter(([k]) => k === "v1").map(([, v]) => v);
  if (!timestamp || signatures.length === 0) return false;
  const age = Math.abs(Date.now() / 1000 - Number(timestamp));
  if (!Number.isFinite(age) || age > 300) return false;
  const expected = crypto.createHmac("sha256", secret).update(`${timestamp}.${rawBody}`).digest("hex");
  return signatures.some((sig) => timingSafeEqual(expected, sig));
}

type StripeEvent = {
  id: string;
  type: string;
  data: { object: Record<string, unknown> };
};

async function markWebhook(provider: string, eventId: string, eventType: string, payload: string): Promise<boolean> {
  const existing = await db.paymentWebhook.findUnique({ where: { provider_eventId: { provider, eventId } } });
  if (existing) {
    if (existing.processed) return false;
    return true;
  }
  await db.paymentWebhook.create({ data: { provider, eventId, eventType, payload } });
  return true;
}

export async function handleStripeEvent(rawBody: string): Promise<{ handled: boolean; message: string }> {
  let event: StripeEvent;
  try {
    event = JSON.parse(rawBody) as StripeEvent;
  } catch {
    return { handled: false, message: "Invalid JSON" };
  }
  const fresh = await markWebhook("stripe", event.id, event.type, rawBody.slice(0, 20_000));
  if (!fresh) return { handled: true, message: "Duplicate webhook ignored" };

  try {
    const obj = event.data.object;
    const md = (obj.metadata ?? {}) as Record<string, string>;
    if (event.type === "checkout.session.completed" && String(md.kind ?? "") === "wallet_topup") {
      const orgId = String(md.organizationId ?? "");
      const amount = Number(obj.amount_total ?? 0);
      if (!orgId) throw new Error("Top-up session missing organization metadata");
      if (!Number.isInteger(amount) || amount <= 0) throw new Error("Top-up session has an invalid amount");
      await db.$transaction([
        db.wallet.upsert({
          where: { organizationId: orgId },
          create: { organizationId: orgId, balanceCents: amount, currency: "USD" },
          update: { balanceCents: { increment: amount } },
        }),
        db.transaction.create({
          data: {
            organizationId: orgId,
            kind: "deposit",
            provider: "stripe",
            providerRef: event.id,
            amountCents: amount,
            currency: "USD",
            status: "succeeded",
            description: "Stripe wallet top-up",
          },
        }),
      ]);
    } else if (event.type === "checkout.session.completed") {
      const orgId = String(md.organizationId ?? "");
      const planId = String(md.planId ?? "");
      const subId = obj.subscription ? String(obj.subscription) : null;
      const amount = Number(obj.amount_total ?? 0);
      if (!orgId || !planId) throw new Error("Checkout session missing organization metadata");
      const periodEnd = new Date(Date.now() + 30 * 86400_000);
      await db.subscription.upsert({
        where: { organizationId: orgId },
        create: {
          organizationId: orgId,
          planId,
          provider: "stripe",
          providerSubId: subId,
          status: "active",
          currentPeriodEnd: periodEnd,
        },
        update: { planId, provider: "stripe", providerSubId: subId, status: "active", currentPeriodEnd: periodEnd },
      });
      await db.organization.update({ where: { id: orgId }, data: { planId } });
      const invoiceNumber = `INV-${Date.now().toString(36).toUpperCase()}`;
      await db.invoice.create({
        data: {
          organizationId: orgId,
          number: invoiceNumber,
          amountCents: amount,
          currency: "USD",
          status: "paid",
          paidAt: new Date(),
          lines: JSON.stringify([{ description: `Subscription — ${planId}`, amountCents: amount }]),
        },
      });
      await db.transaction.create({
        data: {
          organizationId: orgId,
          kind: "subscription",
          provider: "stripe",
          providerRef: event.id,
          amountCents: amount,
          status: "succeeded",
          description: `Stripe subscription payment (${planId})`,
        },
      });
    } else if (event.type === "invoice.paid") {
      const subId = obj.subscription ? String(obj.subscription) : null;
      if (subId) {
        await db.subscription.updateMany({
          where: { providerSubId: subId },
          data: { status: "active", currentPeriodEnd: new Date(Date.now() + 30 * 86400_000) },
        });
      }
    } else if (event.type === "customer.subscription.deleted") {
      const subId = String(obj.id ?? "");
      if (subId) {
        await db.subscription.updateMany({ where: { providerSubId: subId }, data: { status: "canceled" } });
        const sub = await db.subscription.findFirst({ where: { providerSubId: subId } });
        if (sub) {
          await db.organization.update({ where: { id: sub.organizationId }, data: { planId: "free" } });
        }
      }
    }
    await db.paymentWebhook.update({
      where: { provider_eventId: { provider: "stripe", eventId: event.id } },
      data: { processed: true },
    });
    return { handled: true, message: `Processed ${event.type}` };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Webhook processing failed";
    await db.paymentWebhook.update({
      where: { provider_eventId: { provider: "stripe", eventId: event.id } },
      data: { error: message },
    });
    throw err;
  }
}
