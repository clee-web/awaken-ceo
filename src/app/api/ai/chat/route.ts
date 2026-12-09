import { z } from "zod";
import { db } from "@/lib/db";
import { getOrgContext } from "@/lib/auth";
import { fail, handle, ok } from "@/lib/http";
import { enforceAiLimit, LimitError, recordUsage } from "@/lib/limits";
import { buildWebsiteContext, systemPrompt } from "@/lib/ai/context";
import { chatCompletion, openaiConfigured } from "@/lib/integrations/openai";

const schema = z.object({
  websiteId: z.string().nullable().optional(),
  conversationId: z.string().nullable().optional(),
  message: z.string().min(1).max(4000),
});

export async function POST(req: Request) {
  return handle(async () => {
    const ctx = await getOrgContext();
    if (!ctx) return fail("Unauthorized", 401);
    if (!openaiConfigured()) return fail("OpenAI is not configured. Set OPENAI_API_KEY on the server to enable the assistant.", 503);

    const body = schema.parse(await req.json());
    try {
      await enforceAiLimit(ctx.organization.id);
    } catch (err) {
      if (err instanceof LimitError) return fail(err.message, 403);
      throw err;
    }

    let websiteId = body.websiteId || null;
    if (websiteId) {
      const site = await db.website.findFirst({ where: { id: websiteId, organizationId: ctx.organization.id }, select: { id: true } });
      if (!site) return fail("Website not found", 404);
    }

    let conversation = body.conversationId
      ? await db.aiConversation.findFirst({ where: { id: body.conversationId, organizationId: ctx.organization.id } })
      : null;
    if (body.conversationId && !conversation) return fail("Conversation not found", 404);
    if (!conversation) {
      conversation = await db.aiConversation.create({
        data: { organizationId: ctx.organization.id, websiteId, title: body.message.slice(0, 80) },
      });
    }
    websiteId = websiteId ?? conversation.websiteId ?? null;

    await db.aiMessage.create({ data: { conversationId: conversation.id, role: "user", content: body.message } });
    const history = await db.aiMessage.findMany({
      where: { conversationId: conversation.id },
      orderBy: { createdAt: "desc" },
      take: 16,
    });

    const context = await buildWebsiteContext(ctx.organization.id, websiteId);
    const messages = [
      { role: "system" as const, content: systemPrompt(context) },
      ...history.reverse().map((m) => ({ role: (m.role === "user" ? "user" : "assistant") as "user" | "assistant", content: m.content })),
    ];

    let reply: { content: string; model: string; tokens: number };
    try {
      reply = await chatCompletion(messages, { maxTokens: 1400 });
    } catch (err) {
      return fail(err instanceof Error ? err.message : "AI request failed", 502);
    }

    await db.aiMessage.create({ data: { conversationId: conversation.id, role: "assistant", content: reply.content } });
    await db.aiGeneration.create({
      data: {
        organizationId: ctx.organization.id,
        websiteId,
        kind: "chat",
        prompt: body.message.slice(0, 2000),
        output: reply.content,
        model: reply.model,
        tokens: reply.tokens,
      },
    });
    await recordUsage(ctx.organization.id, "ai_generation");

    return ok({ conversationId: conversation.id, reply: reply.content, tokens: reply.tokens });
  });
}
