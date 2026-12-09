import { cookies } from "next/headers";
import { z } from "zod";
import { db } from "@/lib/db";
import { getSessionUser, SESSION_COOKIE } from "@/lib/auth";
import { fail, handle, ok } from "@/lib/http";

export async function POST(req: Request) {
  return handle(async () => {
    const user = await getSessionUser();
    if (!user) return fail("Unauthorized", 401);
    const { organizationId } = z.object({ organizationId: z.string().min(1) }).parse(await req.json());
    const membership = await db.organizationMember.findUnique({
      where: { organizationId_userId: { organizationId, userId: user.id } },
    });
    if (!membership) return fail("You do not belong to this workspace.", 403);
    const store = await cookies();
    store.set("awaken_org", organizationId, { httpOnly: true, sameSite: "lax", path: "/" });
    void SESSION_COOKIE;
    return ok({ ok: true });
  });
}
