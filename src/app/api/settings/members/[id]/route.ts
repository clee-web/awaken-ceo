import { z } from "zod";
import { db } from "@/lib/db";
import { requireOrg } from "@/lib/auth";
import { fail, handle, ok } from "@/lib/http";
import { logActivity } from "@/lib/activity";

async function manageableTarget(ctx: Awaited<ReturnType<typeof requireOrg>>, id: string) {
  const member = await db.organizationMember.findFirst({
    where: { id, organizationId: ctx.organization.id },
    include: { user: { select: { name: true, email: true } } },
  });
  if (!member) return { kind: "error" as const, response: fail("Member not found", 404) };
  if (member.role === "owner") return { kind: "error" as const, response: fail("The workspace owner cannot be changed or removed.", 403) };
  if (member.userId === ctx.user.id) return { kind: "error" as const, response: fail("You cannot change or remove your own membership.", 403) };
  return { kind: "member" as const, member };
}

export async function PATCH(req: Request, { params }: RouteContext<"/api/settings/members/[id]">) {
  return handle(async () => {
    const ctx = await requireOrg();
    if (!["owner", "admin"].includes(ctx.role)) return fail("Only workspace owners and admins can change roles.", 403);
    const { id } = await params;
    const target = await manageableTarget(ctx, id);
    if (target.kind === "error") return target.response;
    const member = target.member;
    if (member.role === "admin" && ctx.role !== "owner") return fail("Only the owner can change an admin's role.", 403);
    const body = z.object({ role: z.enum(["admin", "member", "client"]) }).parse(await req.json());
    if (body.role === "admin" && ctx.role !== "owner") return fail("Only the owner can grant admin access.", 403);

    const updated = await db.organizationMember.update({ where: { id: member.id }, data: { role: body.role } });
    await logActivity(ctx.organization.id, ctx.user.id, "member.role_changed", `${member.user.email}: ${member.role} → ${body.role}`);
    return ok({ member: { id: updated.id, role: updated.role } });
  });
}

export async function DELETE(_req: Request, { params }: RouteContext<"/api/settings/members/[id]">) {
  return handle(async () => {
    const ctx = await requireOrg();
    if (!["owner", "admin"].includes(ctx.role)) return fail("Only workspace owners and admins can remove members.", 403);
    const { id } = await params;
    const target = await manageableTarget(ctx, id);
    if (target.kind === "error") return target.response;
    const member = target.member;
    if (member.role === "admin" && ctx.role !== "owner") return fail("Only the owner can remove an admin.", 403);

    await db.organizationMember.delete({ where: { id: member.id } });
    await logActivity(ctx.organization.id, ctx.user.id, "member.removed", member.user.email);
    return ok({ removed: true });
  });
}
