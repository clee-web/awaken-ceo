import { z } from "zod";
import { db } from "@/lib/db";
import { getOrgContext } from "@/lib/auth";
import { fail, handle, ok } from "@/lib/http";
import { getWordPressConfig, wpCall } from "@/lib/integrations/wordpress";
import { logActivity } from "@/lib/activity";

export async function GET(_req: Request, { params }: RouteContext<"/api/websites/[id]/wordpress/posts">) {
  return handle(async () => {
    const ctx = await getOrgContext();
    if (!ctx) return fail("Unauthorized", 401);
    const { id } = await params;
    const website = await db.website.findFirst({ where: { id, organizationId: ctx.organization.id } });
    if (!website) return fail("Website not found", 404);
    const wp = await getWordPressConfig(id);
    if (!wp) return fail("WordPress is not connected for this website.", 409);
    const res = await wpCall(wp.baseUrl, wp.config, "/wp/v2/posts?per_page=20&context=edit&status=publish,draft&orderby=modified");
    if (!res.ok) return fail(`WordPress API error (HTTP ${res.status}).`, 502);
    const posts = (res.data as { id: number; title?: { rendered?: string }; status?: string; link?: string; modified?: string }[]).map((p) => ({
      id: p.id,
      title: p.title?.rendered ?? "(untitled)",
      status: p.status ?? "unknown",
      link: p.link ?? null,
      modified: p.modified ?? null,
    }));
    return ok({ posts });
  });
}

const createSchema = z.object({
  title: z.string().min(3).max(200),
  content: z.string().min(10).max(100_000),
});

export async function POST(req: Request, { params }: RouteContext<"/api/websites/[id]/wordpress/posts">) {
  return handle(async () => {
    const ctx = await getOrgContext();
    if (!ctx) return fail("Unauthorized", 401);
    const { id } = await params;
    const website = await db.website.findFirst({ where: { id, organizationId: ctx.organization.id } });
    if (!website) return fail("Website not found", 404);
    const wp = await getWordPressConfig(id);
    if (!wp) return fail("WordPress is not connected for this website.", 409);
    const body = createSchema.parse(await req.json());
    const res = await wpCall(wp.baseUrl, wp.config, "/wp/v2/posts", {
      method: "POST",
      body: JSON.stringify({ title: body.title, content: body.content, status: "draft" }),
    });
    if (!res.ok) return fail(`WordPress draft creation failed (HTTP ${res.status}).`, 502);
    const post = res.data as { id: number; link?: string };
    await logActivity(ctx.organization.id, ctx.user.id, "wordpress.draft_created", `${body.title} on ${website.name}`);
    return ok({ post: { id: post.id, link: post.link ?? null, status: "draft" } });
  });
}
