import { z } from "zod";
import { db } from "@/lib/db";
import { requireOrg } from "@/lib/auth";
import { fail, handle, ok } from "@/lib/http";
import { logActivity } from "@/lib/activity";

const schema = z.object({
  name: z.string().trim().min(2).max(80),
  billingEmail: z.union([z.string().trim().email().max(160), z.literal("")]).optional(),
});

export async function PATCH(req: Request) {
  return handle(async () => {
    const ctx = await requireOrg();
    if (!["owner", "admin"].includes(ctx.role)) return fail("Only workspace owners and admins can update organization settings.", 403);
    const body = schema.parse(await req.json());
    const billingEmail = body.billingEmail ? body.billingEmail.toLowerCase() : null;
    const organization = await db.organization.update({
      where: { id: ctx.organization.id },
      data: { name: body.name, billingEmail },
    });
    await logActivity(ctx.organization.id, ctx.user.id, "organization.updated", `name=${body.name}`);
    return ok({ organization: { id: organization.id, name: organization.name, billingEmail: organization.billingEmail } });
  });
}
