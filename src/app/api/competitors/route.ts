import { z } from "zod";
import * as cheerio from "cheerio";
import { db } from "@/lib/db";
import { getOrgContext } from "@/lib/auth";
import { fail, handle, ok } from "@/lib/http";
import { fetchRobotsTxt, robotsAllows, safeFetchHtml } from "@/lib/net/ssrf";
import { logActivity } from "@/lib/activity";

const schema = z.object({ websiteId: z.string().min(1), domain: z.string().min(3).max(200) });

function normalizeDomain(raw: string): URL {
  const trimmed = raw.trim().replace(/\/+$/, "");
  const url = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("invalid protocol");
  return new URL(url.origin);
}

export async function POST(req: Request) {
  return handle(async () => {
    const ctx = await getOrgContext();
    if (!ctx) return fail("Unauthorized", 401);
    if (!["owner", "admin", "member"].includes(ctx.role)) return fail("You do not have permission to add competitors.", 403);
    const body = schema.parse(await req.json());

    const website = await db.website.findFirst({ where: { id: body.websiteId, organizationId: ctx.organization.id } });
    if (!website) return fail("Website not found", 404);

    let origin: URL;
    try {
      origin = normalizeDomain(body.domain);
    } catch {
      return fail("Enter a valid competitor domain, e.g. example.com", 400);
    }
    const host = origin.hostname.replace(/^www\./, "");
    if (host === new URL(website.url).hostname.replace(/^www\./, "")) return fail("That is your own website.", 400);

    const robots = await fetchRobotsTxt(origin.toString());
    if (!robotsAllows(robots, "/")) return fail("The competitor's robots.txt disallows fetching their homepage. Awaken respects robots directives.", 409);

    let snapshot: Record<string, unknown>;
    try {
      const res = await safeFetchHtml(origin.toString(), { timeoutMs: 20_000 });
      if (res.status === 0 || res.status >= 400) return fail(`Competitor homepage returned HTTP ${res.status || "network error"}.`, 502);
      const $ = cheerio.load(res.body);
      const text = $("body").text().replace(/\s+/g, " ").trim();
      const images = $("img").toArray();
      snapshot = {
        status: res.status,
        finalUrl: res.finalUrl,
        title: $("title").first().text().trim() || null,
        metaDescription: $('meta[name="description"]').attr("content")?.trim() || null,
        h1: $("h1").first().text().replace(/\s+/g, " ").trim() || null,
        h2Count: $("h2").length,
        wordCount: text ? text.split(" ").filter(Boolean).length : 0,
        imagesMissingAlt: images.filter((el) => !$(el).attr("alt")?.trim()).length,
        structuredData: $('script[type="application/ld+json"]').length > 0,
        loadMs: res.elapsedMs,
        fetchedAt: new Date().toISOString(),
      };
    } catch (err) {
      return fail(`Could not fetch the competitor homepage: ${err instanceof Error ? err.message : "network error"}`, 502);
    }

    const existing = await db.competitor.findFirst({ where: { websiteId: website.id, domain: host } });
    const competitor = existing
      ? await db.competitor.update({ where: { id: existing.id }, data: { data: JSON.stringify(snapshot), fetchedAt: new Date() } })
      : await db.competitor.create({
          data: { organizationId: ctx.organization.id, websiteId: website.id, domain: host, data: JSON.stringify(snapshot), fetchedAt: new Date() },
        });
    await logActivity(ctx.organization.id, ctx.user.id, "competitor.snapshot", `${host} for ${website.name}`);
    return ok({ competitor });
  });
}
