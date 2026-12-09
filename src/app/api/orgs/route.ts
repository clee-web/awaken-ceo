import { cookies } from "next/headers";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireUser, ORG_COOKIE } from "@/lib/auth";
import { handle, ok } from "@/lib/http";

const schema = z.object({ name: z.string().trim().min(2).max(80) });

function slugify(input: string): string {
  const base = input.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 32) || "workspace";
  return `${base}-${Math.random().toString(36).slice(2, 7)}`;
}

export async function POST(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    const body = schema.parse(await req.json());
    const org = await db.organization.create({
      data: {
        name: body.name,
        slug: slugify(body.name),
        ownerId: user.id,
        billingEmail: user.email,
        planId: "free",
        members: { create: { userId: user.id, role: "owner" } },
        wallet: { create: { balanceCents: 0, currency: "USD" } },
        subscription: { create: { planId: "free", provider: "none", status: "active", currentPeriodEnd: new Date(Date.now() + 3650 * 86400_000) } },
        activityLogs: { create: { actorId: user.id, action: "workspace.created", detail: `Workspace ${body.name} created` } },
      },
    });
    const store = await cookies();
    store.set(ORG_COOKIE, org.id, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/" });
    return ok({ organization: { id: org.id, name: org.name, slug: org.slug } });
  });
}
