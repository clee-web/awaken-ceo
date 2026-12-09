import { db } from "@/lib/db";
import { getOrgContext } from "@/lib/auth";
import { fail, handle, ok } from "@/lib/http";
import { getWordPressConfig, wpCall } from "@/lib/integrations/wordpress";
import { logActivity } from "@/lib/activity";

export async function POST(_req: Request, ctxPromise: RouteContext<"/api/content-projects/[id]/publish">) {
  const { params } = ctxPromise;
  return handle(async () => {
    const ctx = await getOrgContext();
    if (!ctx) return fail("Unauthorized", 401);
    if (!["owner", "admin", "member"].includes(ctx.role)) return fail("You do not have permission to push content.", 403);
    const { id } = await params;

    const project = await db.contentProject.findFirst({ where: { id, organizationId: ctx.organization.id }, include: { website: true } });
    if (!project) return fail("Content project not found", 404);
    if (project.status !== "approved") return fail("Approve the content before pushing it to WordPress.", 409);

    const wp = await getWordPressConfig(project.websiteId);
    if (!wp) return fail("WordPress is not connected for this website. Connect it from the website page.", 409);

    const res = await wpCall(wp.baseUrl, wp.config, "/wp/v2/posts", {
      method: "POST",
      body: JSON.stringify({ title: project.title, content: project.body, status: "draft" }),
    });
    if (!res.ok) return fail(`WordPress rejected the draft (HTTP ${res.status}).`, 502);
    const post = res.data as { id: number; link?: string };
    await logActivity(ctx.organization.id, ctx.user.id, "wordpress.draft_pushed", `${project.title} on ${project.website.name}`);
    return ok({ post: { id: post.id, link: post.link ?? null }, message: "Pushed to WordPress as a draft for review. Nothing is published automatically." });
  });
}
