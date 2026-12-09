import { z } from "zod";
import { db } from "@/lib/db";
import { getOrgContext } from "@/lib/auth";
import { fail, handle, ok } from "@/lib/http";
import { enforceWebsiteLimit } from "@/lib/limits";
import { randomToken } from "@/lib/crypto";
import { logActivity } from "@/lib/activity";

const createSchema = z.object({
  name: z.string().min(2).max(100),
  url: z.string().min(4).max(300),
});

function normalizeUrl(raw: string): string {
  let url = raw.trim();
  if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
  const parsed = new URL(url);
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") throw new Error("Only http/https URLs are supported");
  return parsed.origin;
}

export async function GET() {
  return handle(async () => {
    const ctx = await getOrgContext();
    if (!ctx) return fail("Unauthorized", 401);
    const websites = await db.website.findMany({
      where: { organizationId: ctx.organization.id },
      include: { trackingSite: true, _count: { select: { campaigns: true, audits: true } } },
      orderBy: { createdAt: "desc" },
    });
    return ok({ websites });
  });
}

export async function POST(req: Request) {
  return handle(async () => {
    const ctx = await getOrgContext();
    if (!ctx) return fail("Unauthorized", 401);
    if (!["owner", "admin"].includes(ctx.role)) return fail("Only workspace admins can add websites.", 403);
    const body = createSchema.parse(await req.json());
    const url = normalizeUrl(body.url);
    await enforceWebsiteLimit(ctx.organization.id);

    const existing = await db.website.findFirst({
      where: { organizationId: ctx.organization.id, url },
    });
    if (existing) return fail("This website is already in your workspace.", 409);

    const host = new URL(url).hostname.replace(/^www\./, "");
    const token = randomToken(20);
    const website = await db.website.create({
      data: {
        organizationId: ctx.organization.id,
        name: body.name.trim(),
        url,
        domains: { create: [{ domain: host, isPrimary: true }] },
        verifications: { create: { method: "meta_tag", token, status: "pending" } },
        trackingSite: {
          create: { siteKey: randomToken(16), allowedDomains: JSON.stringify([host, `www.${host}`]) },
        },
      },
    });
    await logActivity(ctx.organization.id, ctx.user.id, "website.created", `${body.name} (${url})`);
    return ok({ website, verificationToken: token });
  });
}
