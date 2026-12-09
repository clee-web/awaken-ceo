import { cookies } from "next/headers";
import { z } from "zod";
import { db } from "@/lib/db";
import { createSession, SESSION_COOKIE, verifyPassword } from "@/lib/auth-core";
import { fail, handle, ok } from "@/lib/http";

const schema = z.object({ email: z.string().email(), password: z.string().min(1) });

const attempts = new Map<string, { count: number; resetAt: number }>();

export async function POST(req: Request) {
  return handle(async () => {
    const body = schema.parse(await req.json());
    const email = body.email.trim().toLowerCase();
    const key = `${email}`;
    const now = Date.now();
    const entry = attempts.get(key);
    if (entry && entry.resetAt > now && entry.count >= 10) {
      return fail("Too many sign-in attempts. Try again in a few minutes.", 429);
    }
    const user = await db.user.findUnique({ where: { email } });
    if (!user || !(await verifyPassword(body.password, user.passwordHash))) {
      attempts.set(key, { count: entry && entry.resetAt > now ? entry.count + 1 : 1, resetAt: now + 10 * 60_000 });
      return fail("Invalid email or password.", 401);
    }
    if (user.suspended) return fail("This account is suspended. Contact support.", 403);
    attempts.delete(key);

    const membership = await db.organizationMember.findFirst({ where: { userId: user.id }, orderBy: { createdAt: "asc" } });
    const { token, expiresAt } = await createSession(user.id);
    const store = await cookies();
    store.set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      expires: expiresAt,
    });
    if (membership) {
      store.set("awaken_org", membership.organizationId, { httpOnly: true, sameSite: "lax", path: "/", expires: expiresAt });
    }
    return ok({ user: { id: user.id, name: user.name, email: user.email }, hasOrganization: !!membership });
  });
}
