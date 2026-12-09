import { z } from "zod";
import { getOrgContext } from "@/lib/auth";
import { fail, handle, ok } from "@/lib/http";
import { reconcileMpesaPayment } from "@/lib/billing/mpesa";

const schema = z.object({ checkoutRequestId: z.string().min(10).max(120) });

export async function POST(req: Request) {
  return handle(async () => {
    const ctx = await getOrgContext();
    if (!ctx) return fail("Unauthorized", 401);
    if (!["owner", "admin"].includes(ctx.role)) return fail("Only workspace admins can check payments.", 403);
    const body = schema.parse(await req.json());
    try {
      const result = await reconcileMpesaPayment({ organizationId: ctx.organization.id, checkoutRequestId: body.checkoutRequestId });
      return ok(result);
    } catch (err) {
      return fail(err instanceof Error ? err.message : "Could not check the payment status.", 502);
    }
  });
}
