import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { randomToken } from "@/lib/crypto";
import { createSession, hashPassword, SESSION_COOKIE } from "@/lib/auth-core";
import { cookies } from "next/headers";
import { fail, handle, ok } from "@/lib/http";
import { sendEmail, verificationEmail } from "@/lib/email";

const schema = z.object({
  name: z.string().min(2).max(80),
  email: z.string().email().max(200),
  password: z.string().min(8).max(200),
  organizationName: z.string().max(80).optional(),
});

function slugify(input: string): string {
  const base = input.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 32) || "workspace";
  return `${base}-${Math.random().toString(36).slice(2, 7)}`;
}

export async function POST(req: Request) {
  return handle(async () => {
    const body = schema.parse(await req.json());
    const email = body.email.trim().toLowerCase();
    const existing = await db.user.findUnique({ where: { email } });
    if (existing) return fail("An account with this email already exists.", 409);

    const verifyToken = randomToken(24);
    const adminEmails = (process.env.ADMIN_EMAILS ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
    const user = await db.user.create({
      data: {
        name: body.name.trim(),
        email,
        passwordHash: await hashPassword(body.password),
        verifyToken,
        isAdmin: adminEmails.includes(email),
      },
    });

    const orgName = body.organizationName?.trim() || `${body.name.split(" ")[0]}'s workspace`;
    const org = await db.organization.create({
      data: {
        name: orgName,
        slug: slugify(orgName),
        ownerId: user.id,
        billingEmail: email,
        planId: "free",
        members: { create: { userId: user.id, role: "owner" } },
        wallet: { create: { balanceCents: 0, currency: "USD" } },
        subscription: { create: { planId: "free", provider: "none", status: "active", currentPeriodEnd: new Date(Date.now() + 3650 * 86400_000) } },
        activityLogs: { create: { actorId: user.id, action: "workspace.created", detail: `Workspace ${orgName} created` } },
      },
    });

    const { token, expiresAt } = await createSession(user.id);
    const store = await cookies();
    store.set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      expires: expiresAt,
    });
    store.set("awaken_org", org.id, { httpOnly: true, sameSite: "lax", path: "/", expires: expiresAt });

    const appUrl = (process.env.APP_URL ?? process.env.RENDER_EXTERNAL_URL ?? new URL(req.url).origin).replace(/\/+$/, "");
    const mail = verificationEmail(user.name, `${appUrl}/verify-email?token=${verifyToken}`);
    const sent = await sendEmail({ to: email, ...mail });
    if (!sent.ok && process.env.NODE_ENV === "production") {
      // Registration still succeeds; the address can be verified later.
      console.warn("[email] verification email not sent:", sent.error);
    }

    return ok({
      user: { id: user.id, email: user.email, name: user.name },
      organization: { id: org.id, name: org.name },
      emailSent: sent.ok,
      // In non-production environments the verification link is returned directly
      // so the flow is testable without a mail provider.
      verifyUrl: process.env.NODE_ENV === "production" ? undefined : `/verify-email?token=${verifyToken}`,
    });
  });
}
