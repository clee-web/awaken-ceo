import "server-only";
import { db } from "../db";
import { normalizeKenyanPhone } from "./phone";
import { interpretStkQuery } from "./mpesa-query";

export function mpesaConfigured(): boolean {
  return !!(process.env.MPESA_CONSUMER_KEY && process.env.MPESA_CONSUMER_SECRET && process.env.MPESA_SHORTCODE && process.env.MPESA_PASSKEY);
}

export function mpesaBaseUrl(): string {
  return process.env.MPESA_ENV === "production" ? "https://api.safaricom.co.ke" : "https://sandbox.safaricom.co.ke";
}

function mpesaTimestamp(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

function stkPassword(timestamp: string): string {
  const shortcode = process.env.MPESA_SHORTCODE!;
  return Buffer.from(`${shortcode}${process.env.MPESA_PASSKEY!}${timestamp}`).toString("base64");
}

function accountReference(organizationId: string): string {
  return `AWKN-${organizationId.slice(-8).toUpperCase()}`;
}

async function mpesaToken(): Promise<string> {
  const key = process.env.MPESA_CONSUMER_KEY!;
  const secret = process.env.MPESA_CONSUMER_SECRET!;
  const res = await fetch(`${mpesaBaseUrl()}/oauth/v1/generate?grant_type=client_credentials`, {
    headers: { authorization: `Basic ${Buffer.from(`${key}:${secret}`).toString("base64")}` },
    signal: AbortSignal.timeout(20_000),
  });
  const json = (await res.json().catch(() => ({}))) as { access_token?: string; errorMessage?: string };
  if (!res.ok || !json.access_token) throw new Error(`M-Pesa auth failed: ${json.errorMessage ?? res.status}`);
  return json.access_token;
}

export { normalizeKenyanPhone } from "./phone";

type MpesaTx = { id: string; organizationId: string; amountCents: number; currency: string; metadata: string };

/** Credits the wallet only if this transaction is still pending, so the
 * callback and the status query can never double-credit a payment. */
async function creditMpesaTransaction(tx: MpesaTx, extra: Record<string, unknown>): Promise<boolean> {
  return db.$transaction(async (client) => {
    const claimed = await client.transaction.updateMany({
      where: { id: tx.id, status: "pending" },
      data: { status: "succeeded", metadata: JSON.stringify({ ...JSON.parse(tx.metadata || "{}"), ...extra }) },
    });
    if (claimed.count === 0) return false;
    await client.wallet.upsert({
      where: { organizationId: tx.organizationId },
      create: { organizationId: tx.organizationId, balanceCents: tx.amountCents, currency: tx.currency },
      update: { balanceCents: { increment: tx.amountCents } },
    });
    return true;
  });
}

async function failMpesaTransaction(tx: MpesaTx, reason: string): Promise<void> {
  await db.transaction.updateMany({
    where: { id: tx.id, status: "pending" },
    data: { status: "failed", metadata: JSON.stringify({ ...JSON.parse(tx.metadata || "{}"), failureReason: reason }) },
  });
}

export async function initiateMpesaTopUp(opts: {
  organizationId: string;
  phone: string;
  amountKes: number;
  appUrl: string;
}): Promise<{ checkoutRequestId: string; message: string }> {
  if (!mpesaConfigured()) {
    throw new Error("M-Pesa is not configured. Set MPESA_CONSUMER_KEY, MPESA_CONSUMER_SECRET, MPESA_SHORTCODE and MPESA_PASSKEY.");
  }
  const phone = normalizeKenyanPhone(opts.phone);
  if (!phone) throw new Error("Enter a valid Kenyan phone number (e.g. 2547XXXXXXXX).");
  if (!Number.isInteger(opts.amountKes) || opts.amountKes < 10) throw new Error("Minimum top-up is KES 10.");

  const shortcode = process.env.MPESA_SHORTCODE!;
  const timestamp = mpesaTimestamp();
  const callback = process.env.MPESA_CALLBACK_URL || `${opts.appUrl}/api/webhooks/mpesa`;
  const transactionType = process.env.MPESA_TRANSACTION_TYPE === "till" ? "CustomerBuyGoodsOnline" : "CustomerPayBillOnline";
  const token = await mpesaToken();

  const res = await fetch(`${mpesaBaseUrl()}/mpesa/stkpush/v1/processrequest`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({
      BusinessShortCode: shortcode,
      Password: stkPassword(timestamp),
      Timestamp: timestamp,
      TransactionType: transactionType,
      Amount: opts.amountKes,
      PartyA: phone,
      PartyB: shortcode,
      PhoneNumber: phone,
      CallBackURL: callback,
      AccountReference: accountReference(opts.organizationId),
      TransactionDesc: "Awaken wallet top-up",
    }),
    signal: AbortSignal.timeout(30_000),
  });
  const json = (await res.json().catch(() => ({}))) as {
    CheckoutRequestID?: string;
    MerchantRequestID?: string;
    ResponseDescription?: string;
    errorMessage?: string;
  };
  if (!res.ok || !json.CheckoutRequestID) throw new Error(`M-Pesa STK push failed: ${json.errorMessage ?? json.ResponseDescription ?? res.status}`);

  await db.transaction.create({
    data: {
      organizationId: opts.organizationId,
      kind: "deposit",
      provider: "mpesa",
      providerRef: json.CheckoutRequestID,
      amountCents: opts.amountKes * 100,
      currency: "KES",
      status: "pending",
      description: `M-Pesa wallet top-up for ${phone}`,
      metadata: JSON.stringify({ merchantRequestId: json.MerchantRequestID ?? null, phone }),
    },
  });
  return { checkoutRequestId: json.CheckoutRequestID, message: json.ResponseDescription ?? "STK push sent. Complete the payment on your phone." };
}

type MpesaCallbackBody = {
  Body?: {
    stkCallback?: {
      MerchantRequestID?: string;
      CheckoutRequestID?: string;
      ResultCode?: number;
      ResultDesc?: string;
      CallbackMetadata?: { Item?: { Name: string; Value?: string | number }[] };
    };
  };
};

export async function handleMpesaCallback(rawBody: string): Promise<{ handled: boolean; message: string }> {
  let body: MpesaCallbackBody;
  try {
    body = JSON.parse(rawBody) as MpesaCallbackBody;
  } catch {
    return { handled: false, message: "Invalid JSON" };
  }
  const cb = body.Body?.stkCallback;
  if (!cb?.CheckoutRequestID) return { handled: false, message: "Missing checkout request ID" };
  const fresh = await db.paymentWebhook
    .create({ data: { provider: "mpesa", eventId: cb.CheckoutRequestID, eventType: "stk_callback", payload: rawBody.slice(0, 20_000), processed: false } })
    .then(() => true)
    .catch(() => false);
  if (!fresh) return { handled: true, message: "Duplicate callback ignored" };

  const tx = await db.transaction.findUnique({ where: { providerRef: cb.CheckoutRequestID } });
  if (!tx) return { handled: true, message: "Unknown transaction reference" };
  if (tx.status !== "pending") return { handled: true, message: "Transaction already finalized" };

  const markWebhook = (data: { processed: boolean; error?: string }) =>
    db.paymentWebhook.update({ where: { provider_eventId: { provider: "mpesa", eventId: cb.CheckoutRequestID! } }, data });

  if (cb.ResultCode === 0) {
    const items = cb.CallbackMetadata?.Item ?? [];
    const receipt = items.find((i) => i.Name === "MpesaReceiptNumber")?.Value?.toString() ?? null;
    const paidKes = Number(items.find((i) => i.Name === "Amount")?.Value);
    if (Number.isFinite(paidKes) && Math.round(paidKes * 100) !== tx.amountCents) {
      await failMpesaTransaction(tx, `Amount mismatch: expected ${tx.amountCents / 100} KES, Safaricom reported ${paidKes} KES`);
      await markWebhook({ processed: true, error: "Amount mismatch" });
      return { handled: true, message: "Amount mismatch — wallet not credited" };
    }
    const credited = await creditMpesaTransaction(tx, { receipt, reconciledBy: "callback" });
    await markWebhook({ processed: true });
    return { handled: true, message: credited ? "Wallet credited" : "Transaction already finalized" };
  }

  await failMpesaTransaction(tx, cb.ResultDesc ?? "Payment failed");
  await markWebhook({ processed: true, error: cb.ResultDesc ?? "Payment failed" });
  return { handled: true, message: `Payment failed: ${cb.ResultDesc ?? "unknown reason"}` };
}

/**
 * Fallback when Safaricom's callback never arrives: asks Daraja for the STK
 * result and finalizes the transaction exactly like the callback does.
 */
export async function reconcileMpesaPayment(opts: { organizationId: string; checkoutRequestId: string }): Promise<{ status: string; message: string }> {
  const tx = await db.transaction.findFirst({
    where: { providerRef: opts.checkoutRequestId, provider: "mpesa", organizationId: opts.organizationId },
  });
  if (!tx) throw new Error("Payment request not found.");
  if (tx.status === "succeeded") return { status: "succeeded", message: "Payment confirmed. Wallet credited." };
  if (tx.status === "failed") return { status: "failed", message: "Payment was not completed. No funds were credited." };
  if (!mpesaConfigured()) throw new Error("M-Pesa is not configured.");

  const shortcode = process.env.MPESA_SHORTCODE!;
  const timestamp = mpesaTimestamp();
  const token = await mpesaToken();
  const res = await fetch(`${mpesaBaseUrl()}/mpesa/stkpushquery/v1/query`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({
      BusinessShortCode: shortcode,
      Password: stkPassword(timestamp),
      Timestamp: timestamp,
      CheckoutRequestID: opts.checkoutRequestId,
    }),
    signal: AbortSignal.timeout(20_000),
  });
  const json = (await res.json().catch(() => ({}))) as { ResultCode?: string; ResultDesc?: string; errorCode?: string; errorMessage?: string };
  const result = interpretStkQuery(json);

  if (result.kind === "pending") return { status: "pending", message: result.reason };
  if (result.kind === "failed") {
    await failMpesaTransaction(tx, result.reason);
    return { status: "failed", message: result.reason };
  }
  const credited = await creditMpesaTransaction(tx, { reconciledBy: "stk_query" });
  return credited
    ? { status: "succeeded", message: "Payment confirmed by Safaricom. Wallet credited." }
    : { status: "succeeded", message: "Payment confirmed. Wallet credited." };
}
