import { z } from "zod";
import { db } from "@/lib/db";
import { requireOrg } from "@/lib/auth";
import { fail, handle, ok } from "@/lib/http";
import { enforceTeamLimit } from "@/lib/limits";
import { logActivity } from "@/lib/activity";

const schema = z.object({
  email: z.string().trim().email().max(160),
  role: z.enum(["admin", "member", "client"]),
});

export async function POST(req: Request) {
  return handle(async () => {
    const ctx = await requireOrg();
    if (!["owner", "admin"].includes(ctx.role)) return fail("Only workspace owners and admins can add members.", 403);
    const body = schema.parse(await req.json());
    if (body.role === "admin" && ctx.role !== "owner") return fail("Only the owner can grant admin access.", 403);
    await enforceTeamLimit(ctx.organization.id);

    const email = body.email.toLowerCase();
    const user = await db.user.findUnique({ where: { email } });
    if (!user) {
      return fail(`${email} does not have an Awaken account yet. They need to register before you can add them to this workspace.`, 404);
    }
    if (user.suspended) return fail("This account is suspended and cannot join a workspace.", 403);
    const existing = await db.organizationMember.findUnique({
      where: { organizationId_userId: { organizationId: ctx.organization.id, userId: user.id } },
    });
    if (existing) return fail(`${email} is already a member of this workspace.`, 409);

    const member = await db.organizationMember.create({
      data: { organizationId: ctx.organization.id, userId: user.id, role: body.role },
    });
    await logActivity(ctx.organization.id, ctx.user.id, "member.added", `${email} as ${body.role}`);
    return ok({ member: { id: member.id, userId: user.id, name: user.name, email: user.email, role: member.role } });
  });
}
