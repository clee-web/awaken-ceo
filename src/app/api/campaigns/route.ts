import { z } from "zod";
import { db } from "@/lib/db";
import { getOrgContext } from "@/lib/auth";
import { fail, handle, ok } from "@/lib/http";
import { enforceCampaignLimit, LimitError } from "@/lib/limits";
import { channelMeta } from "@/lib/providers";
import { logActivity } from "@/lib/activity";

const objectiveEnum = z.enum(["visits", "leads", "sales", "awareness", "content", "referral", "app_installs"]);

const createSchema = z.object({
  websiteId: z.string().min(1),
  name: z.string().min(2).max(120),
  objective: objectiveEnum,
  channel: z.string().min(1),
  landingPage: z.string().min(1).max(500),
  currency: z.string().length(3).default("USD"),
  dailyBudget: z.number().positive().max(1_000_000),
  totalBudget: z.number().positive().max(100_000_000),
  startDate: z.string().optional().nullable(),
  endDate: z.string().optional().nullable(),
  targeting: z
    .object({
      country: z.string().max(2).optional(),
      region: z.string().max(80).optional(),
      city: z.string().max(80).optional(),
      language: z.string().max(10).optional(),
      device: z.enum(["all", "mobile", "desktop", "tablet"]).optional(),
      interests: z.array(z.string().max(60)).max(20).optional(),
    })
    .optional(),
  utm: z
    .object({
      utm_source: z.string().max(80).optional(),
      utm_medium: z.string().max(80).optional(),
      utm_campaign: z.string().max(120).optional(),
      utm_content: z.string().max(120).optional(),
      utm_term: z.string().max(120).optional(),
    })
    .optional(),
  creative: z
    .object({
      headlines: z.string().max(500).optional(),
      descriptions: z.string().max(800).optional(),
      primaryText: z.string().max(1000).optional(),
      subject: z.string().max(160).optional(),
    })
    .optional(),
  schedule: z.object({ days: z.array(z.number().int().min(0).max(6)).max(7).optional(), timezone: z.string().max(60).optional() }).optional(),
  bidding: z.string().max(40).optional(),
});

function slug(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)+/g, "")
    .slice(0, 60);
}

function normalizeLanding(raw: string, websiteUrl: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith("/")) return new URL(trimmed, websiteUrl).toString();
  const url = new URL(trimmed);
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("Landing page must be an http(s) URL");
  return url.toString();
}

export async function GET() {
  return handle(async () => {
    const ctx = await getOrgContext();
    if (!ctx) return fail("Unauthorized", 401);
    const campaigns = await db.campaign.findMany({
      where: { organizationId: ctx.organization.id },
      include: { website: { select: { id: true, name: true } }, budget: true, statistics: true },
      orderBy: { createdAt: "desc" },
    });
    return ok({ campaigns });
  });
}

export async function POST(req: Request) {
  return handle(async () => {
    const ctx = await getOrgContext();
    if (!ctx) return fail("Unauthorized", 401);
    if (!["owner", "admin", "member"].includes(ctx.role)) return fail("You do not have permission to create campaigns.", 403);
    const body = createSchema.parse(await req.json());

    const meta = channelMeta(body.channel);
    if (!meta) return fail("Unknown channel", 400);

    const website = await db.website.findFirst({ where: { id: body.websiteId, organizationId: ctx.organization.id } });
    if (!website) return fail("Website not found", 404);

    if (!meta.builtin) {
      const account = await db.connectedAccount.findUnique({
        where: { organizationId_provider: { organizationId: ctx.organization.id, provider: body.channel } },
      });
      if (!account || account.status !== "connected") {
        return fail(`${meta.name} is not connected. Connect an authorized account in Integrations before creating this campaign.`, 409);
      }
    }

    if (body.totalBudget < body.dailyBudget) return fail("Total budget must be at least the daily budget.", 400);
    if (body.startDate && body.endDate && new Date(body.endDate) <= new Date(body.startDate)) {
      return fail("End date must be after the start date.", 400);
    }

    let landingPage: string;
    try {
      landingPage = normalizeLanding(body.landingPage, website.url);
    } catch {
      return fail("Landing page must be a valid URL or a path on your website.", 400);
    }

    try {
      await enforceCampaignLimit(ctx.organization.id);
    } catch (err) {
      if (err instanceof LimitError) return fail(err.message, 403);
      throw err;
    }

    const utm = {
      utm_source: body.utm?.utm_source || meta.id,
      utm_medium: body.utm?.utm_medium || (meta.id === "email" ? "email" : meta.id === "social" ? "social" : meta.id === "referral" ? "referral" : "paid"),
      utm_campaign: body.utm?.utm_campaign || slug(body.name),
      ...(body.utm?.utm_content ? { utm_content: body.utm.utm_content } : {}),
      ...(body.utm?.utm_term ? { utm_term: body.utm.utm_term } : {}),
    };

    const campaign = await db.campaign.create({
      data: {
        organizationId: ctx.organization.id,
        websiteId: website.id,
        name: body.name.trim(),
        objective: body.objective,
        channel: body.channel,
        landingPage,
        utm: JSON.stringify(utm),
        currency: body.currency.toUpperCase(),
        startDate: body.startDate ? new Date(body.startDate) : null,
        endDate: body.endDate ? new Date(body.endDate) : null,
        settings: {
          create: {
            bidding: body.bidding ?? null,
            schedule: JSON.stringify(body.schedule ?? {}),
            creative: JSON.stringify(body.creative ?? {}),
            audience: JSON.stringify(body.targeting ?? {}),
          },
        },
        targets: {
          create: [
            {
              country: body.targeting?.country || null,
              region: body.targeting?.region || null,
              city: body.targeting?.city || null,
              language: body.targeting?.language || null,
              device: body.targeting?.device && body.targeting.device !== "all" ? body.targeting.device : null,
              interests: JSON.stringify(body.targeting?.interests ?? []),
            },
          ],
        },
        budget: {
          create: {
            dailyCents: Math.round(body.dailyBudget * 100),
            totalCents: Math.round(body.totalBudget * 100),
            currency: body.currency.toUpperCase(),
          },
        },
        statusHistory: { create: { toStatus: "draft", reason: "Created from the campaign wizard" } },
      },
    });

    await logActivity(ctx.organization.id, ctx.user.id, "campaign.created", `${campaign.name} (${meta.name})`);
    return ok({ campaign });
  });
}
