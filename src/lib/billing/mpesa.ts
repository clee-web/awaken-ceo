import "server-only";
import { db } from "../db";
import { normalizeKenyanPhone } from "./phone";

export function mpesaConfigured(): boolean {
  return !!(process.env.MPESA_CONSUMER_KEY && process.env.MPESA_CONSUMER_SECRET && process.env.MPESA_SHORTCODE && process.env.MPESA_PASSKEY);
}

function mpesaTimestamp(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

async function mpesaToken(): Promise<string> {
  const key = process.env.MPESA_CONSUMER_KEY!;
  const secret = process.env.MPESA_CONSUMER_SECRET!;
  const res = await fetch("https://sandbox.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials", {
    headers: { authorization: `Basic ${Buffer.from(`${key}:${secret}`).toString("base64")}` },
    signal: AbortSignal.timeout(20_000),
  });
  const json = (await res.json().catch(() => ({}))) as { access_token?: string; errorMessage?: string };
  if (!res.ok || !json.access_token) throw new Error(`M-Pesa auth failed: ${json.errorMessage ?? res.status}`);
  return json.access_token;
}

export { normalizeKenyanPhone } from "./phone";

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
  const passkey = process.env.MPESA_PASSKEY!;
  const timestamp = mpesaTimestamp();
  const password = Buffer.from(`${shortcode}${passkey}${timestamp}`).toString("base64");
  const callback = process.env.MPESA_CALLBACK_URL || `${opts.appUrl}/api/webhooks/mpesa`;
  const token = await mpesaToken();

  const res = await fetch("https://sandbox.safaricom.co.ke/mpesa/stkpush/v1/processrequest", {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({
      BusinessShortCode: shortcode,
      Password: password,
      Timestamp: timestamp,
      TransactionType: "CustomerPayBillOnline",
      Amount: opts.amountKes,
      PartyA: phone,
      PartyB: shortcode,
      PhoneNumber: phone,
      CallBackURL: callback,
      AccountReference: "AWAKEN",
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

  if (cb.ResultCode === 0) {
    const receipt = cb.CallbackMetadata?.Item?.find((i) => i.Name === "MpesaReceiptNumber")?.Value?.toString() ?? null;
    await db.$transaction([
      db.transaction.update({
        where: { id: tx.id },
        data: { status: "succeeded", metadata: JSON.stringify({ ...JSON.parse(tx.metadata || "{}"), receipt }) },
      }),
      db.wallet.upsert({
        where: { organizationId: tx.organizationId },
        create: { organizationId: tx.organizationId, balanceCents: tx.amountCents, currency: tx.currency },
        update: { balanceCents: { increment: tx.amountCents } },
      }),
    ]);
    await db.paymentWebhook.update({ where: { provider_eventId: { provider: "mpesa", eventId: cb.CheckoutRequestID } }, data: { processed: true } });
    return { handled: true, message: "Wallet credited" };
  }

  await db.transaction.update({ where: { id: tx.id }, data: { status: "failed" } });
  await db.paymentWebhook.update({
    where: { provider_eventId: { provider: "mpesa", eventId: cb.CheckoutRequestID } },
    data: { processed: true, error: cb.ResultDesc ?? "Payment failed" },
  });
  return { handled: true, message: `Payment failed: ${cb.ResultDesc ?? "unknown reason"}` };
}
