import { z } from "zod";
import { db } from "@/lib/db";
import { fail, handle, ok } from "@/lib/http";

export async function POST(req: Request) {
  return handle(async () => {
    const { token } = z.object({ token: z.string().min(10) }).parse(await req.json());
    const user = await db.user.findFirst({ where: { verifyToken: token } });
    if (!user) return fail("Verification link is invalid or already used.", 400);
    await db.user.update({ where: { id: user.id }, data: { emailVerified: new Date(), verifyToken: null } });
    return ok({ verified: true, email: user.email });
  });
}
