import { z } from "zod";
import { db } from "@/lib/db";
import { getOrgContext } from "@/lib/auth";
import { fail, handle, ok } from "@/lib/http";
import { enforceAiLimit, LimitError, recordUsage } from "@/lib/limits";
import { buildWebsiteContext, systemPrompt } from "@/lib/ai/context";
import { chatCompletion, openaiConfigured } from "@/lib/integrations/openai";

const kindEnum = z.enum(["content_brief", "blog_outline", "blog_draft", "meta_tags", "faq", "ad_copy"]);

const schema = z.object({
  websiteId: z.string().nullable().optional(),
  kind: kindEnum,
  prompt: z.string().min(3).max(4000),
  save: z.boolean().default(false),
  title: z.string().max(200).optional(),
});

const instructions: Record<z.infer<typeof kindEnum>, string> = {
  content_brief:
    "Produce a detailed content brief: target intent, primary and secondary keywords from the workspace data, outline with H2/H3, questions to answer, internal link suggestions, and word count. Do not invent search volumes.",
  blog_outline: "Produce a blog post outline (title, slug, H2/H3 sections with one-line summaries, target word count per section, FAQ questions).",
  blog_draft: "Write a complete, publish-ready blog draft in markdown with title, intro, H2/H3 sections, examples, and conclusion. Keep claims factual; do not invent statistics.",
  meta_tags: "Produce a title tag (≤60 chars) and meta description (≤160 chars) plus an H1 alternative. Provide three variants with their exact character counts.",
  faq: "Produce 6-10 FAQ pairs based on search intent. Answers must be concise, factual and free of invented numbers.",
  ad_copy: "Produce ad copy variants (3 headlines ≤30 chars, 2 descriptions ≤90 chars, 1 primary text) aligned with the campaign objective. No unverifiable claims.",
};

const projectType: Partial<Record<z.infer<typeof kindEnum>, string>> = {
  content_brief: "brief",
  blog_outline: "brief",
  blog_draft: "blog",
  faq: "blog",
  meta_tags: "landing",
  ad_copy: "landing",
};

export async function POST(req: Request) {
  return handle(async () => {
    const ctx = await getOrgContext();
    if (!ctx) return fail("Unauthorized", 401);
    if (!openaiConfigured()) return fail("OpenAI is not configured. Set OPENAI_API_KEY on the server to enable AI generation.", 503);

    const body = schema.parse(await req.json());
    try {
      await enforceAiLimit(ctx.organization.id);
    } catch (err) {
      if (err instanceof LimitError) return fail(err.message, 403);
      throw err;
    }

    if (body.websiteId) {
      const site = await db.website.findFirst({ where: { id: body.websiteId, organizationId: ctx.organization.id }, select: { id: true } });
      if (!site) return fail("Website not found", 404);
    }

    const context = await buildWebsiteContext(ctx.organization.id, body.websiteId ?? null);
    const messages = [
      { role: "system" as const, content: systemPrompt(context) },
      { role: "user" as const, content: `${instructions[body.kind]}\n\nREQUEST:\n${body.prompt}` },
    ];

    let result: { content: string; model: string; tokens: number };
    try {
      result = await chatCompletion(messages, { maxTokens: 2200, temperature: 0.55 });
    } catch (err) {
      return fail(err instanceof Error ? err.message : "AI generation failed", 502);
    }

    const generation = await db.aiGeneration.create({
      data: {
        organizationId: ctx.organization.id,
        websiteId: body.websiteId || null,
        kind: body.kind,
        prompt: body.prompt,
        output: result.content,
        model: result.model,
        tokens: result.tokens,
      },
    });
    await recordUsage(ctx.organization.id, "ai_generation");

    let projectId: string | null = null;
    if (body.save && body.websiteId) {
      const project = await db.contentProject.create({
        data: {
          organizationId: ctx.organization.id,
          websiteId: body.websiteId,
          title: body.title?.trim() || body.prompt.slice(0, 120),
          contentType: projectType[body.kind] ?? "brief",
          body: result.content,
        },
      });
      projectId = project.id;
    }

    return ok({ generationId: generation.id, output: result.content, model: result.model, projectId });
  });
}
