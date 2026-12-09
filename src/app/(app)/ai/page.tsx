import Link from "next/link";
import { requireOrg } from "@/lib/auth";
import { db } from "@/lib/db";
import { currentPeriod } from "@/lib/plans";
import { getPlanForOrg } from "@/lib/limits";
import { openaiConfigured } from "@/lib/integrations/openai";
import { Card, PageHeader } from "@/components/ui";
import AiChat from "@/components/ai/chat";
import { timeAgo } from "@/lib/format";

export default async function AiPage({ searchParams }: PageProps<"/ai">) {
  const ctx = await requireOrg();
  const sp = await searchParams;
  const selectedId = typeof sp.c === "string" ? sp.c : null;

  const [websites, conversations, plan, usage] = await Promise.all([
    db.website.findMany({ where: { organizationId: ctx.organization.id }, select: { id: true, name: true } }),
    db.aiConversation.findMany({
      where: { organizationId: ctx.organization.id },
      include: { _count: { select: { messages: true } } },
      orderBy: { updatedAt: "desc" },
      take: 20,
    }),
    getPlanForOrg(ctx.organization.id),
    db.usageRecord.aggregate({ where: { organizationId: ctx.organization.id, metric: "ai_generation", period: currentPeriod() }, _sum: { amount: true } }),
  ]);

  const messages = selectedId
    ? await db.aiMessage.findMany({
        where: { conversation: { id: selectedId, organizationId: ctx.organization.id } },
        orderBy: { createdAt: "asc" },
        take: 100,
      })
    : [];
  const selected = conversations.find((c) => c.id === selectedId) ?? null;
  const used = usage._sum.amount ?? 0;

  return (
    <div>
      <PageHeader
        title="AI assistant"
        subtitle="Grounded in your audits, rankings, tracked traffic and campaign stats. It answers from your data — and says what is missing."
        actions={<Link href="/content" className="btn">Content studio</Link>}
      />

      <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
        <Card className="h-fit">
          <div className="card-head">
            <span className="card-title">Conversations</span>
            <Link href="/ai" className="text-[11px] text-cyan hover:underline">New</Link>
          </div>
          <div className="max-h-[600px] overflow-y-auto p-2">
            {conversations.length === 0 ? (
              <p className="p-3 text-[11px] text-muted">No conversations yet. Start one from the prompt below.</p>
            ) : (
              <ul className="space-y-1">
                {conversations.map((c) => (
                  <li key={c.id}>
                    <Link
                      href={`/ai?c=${c.id}`}
                      className={`block rounded-lg px-2.5 py-2 ${selectedId === c.id ? "bg-white/5" : "hover:bg-white/[0.03]"}`}
                    >
                      <div className="truncate text-[12px] text-ink">{c.title}</div>
                      <div className="text-[10px] text-muted">{c._count.messages} messages · {timeAgo(c.updatedAt)}</div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>

        <AiChat
          websites={websites}
          initialWebsiteId={selected?.websiteId ?? websites[0]?.id ?? ""}
          initialConversationId={selected?.id ?? null}
          initialMessages={messages.map((m) => ({ id: m.id, role: m.role, content: m.content }))}
          configured={openaiConfigured()}
          creditsLeft={Math.max(0, plan.aiCreditsPerMonth - used)}
        />
      </div>
    </div>
  );
}
