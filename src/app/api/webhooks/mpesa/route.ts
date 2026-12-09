import { handleMpesaCallback } from "@/lib/billing/mpesa";

export async function POST(req: Request) {
  const raw = await req.text();
  const result = await handleMpesaCallback(raw);
  // Daraja expects a 200 acknowledgement; failures are recorded in PaymentWebhook.
  return Response.json({ ResultCode: 0, ResultDesc: result.handled ? "Accepted" : result.message });
}
