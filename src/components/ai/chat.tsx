"use client";

import { useRef, useState } from "react";
import { Loader2, SendHorizontal, Sparkles } from "lucide-react";

type Msg = { id: string; role: string; content: string };

const starters = [
  "What are my highest-impact SEO fixes right now?",
  "Where is my biggest traffic opportunity?",
  "Draft a 90-day action plan for this website.",
  "Why did my rankings change recently?",
];

export default function AiChat({
  websites,
  initialWebsiteId,
  initialConversationId,
  initialMessages,
  configured,
  creditsLeft,
}: {
  websites: { id: string; name: string }[];
  initialWebsiteId: string;
  initialConversationId: string | null;
  initialMessages: Msg[];
  configured: boolean;
  creditsLeft: number;
}) {
  const [websiteId, setWebsiteId] = useState(initialWebsiteId);
  const [conversationId, setConversationId] = useState<string | null>(initialConversationId);
  const [messages, setMessages] = useState<Msg[]>(initialMessages);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  async function send(text: string) {
    const message = text.trim();
    if (!message || sending) return;
    setSending(true);
    setError(null);
    setMessages((m) => [...m, { id: `local-${Date.now()}`, role: "user", content: message }]);
    setInput("");
    const res = await fetch("/api/ai/chat", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ websiteId: websiteId || null, conversationId, message }),
    });
    const json = (await res.json()) as { conversationId?: string; reply?: string; error?: string };
    setSending(false);
    if (!res.ok || !json.reply) {
      setError(json.error ?? "The assistant could not answer.");
      return;
    }
    if (json.conversationId) setConversationId(json.conversationId);
    setMessages((m) => [...m, { id: `reply-${Date.now()}`, role: "assistant", content: json.reply! }]);
    setTimeout(() => endRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
  }

  return (
    <div className="card flex h-[640px] flex-col">
      <div className="card-head">
        <span className="card-title">Awaken AI assistant</span>
        <div className="flex items-center gap-2">
          <select className="input h-7 w-40 px-2 py-0 text-[11px]" value={websiteId} onChange={(e) => setWebsiteId(e.target.value)}>
            <option value="">General (no website)</option>
            {websites.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
          </select>
          <span className="text-[10px] text-muted">{creditsLeft} credits left</span>
        </div>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {!configured ? (
          <div className="rounded-lg border border-amber/40 bg-amber/10 px-3 py-2 text-[12px] text-amber">
            OpenAI is not configured. Set OPENAI_API_KEY on the server to enable the assistant. Nothing is simulated in the meantime.
          </div>
        ) : null}
        {messages.length === 0 ? (
          <div className="mx-auto mt-10 max-w-md text-center">
            <Sparkles className="mx-auto size-6 text-purple" />
            <p className="mt-2 text-[13px] font-medium">Ask about your real website data</p>
            <p className="mt-1 text-[11px] leading-relaxed text-muted">
              The assistant reads your latest audit, tracked rankings, first-party traffic and campaign statistics. It will say when data is missing instead of guessing.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-1.5">
              {starters.map((s) => (
                <button key={s} className="rounded-full border border-line px-2.5 py-1 text-[11px] text-muted hover:text-ink" onClick={() => send(s)}>
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((m) => (
            <div key={m.id} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[85%] whitespace-pre-wrap rounded-xl px-3.5 py-2.5 text-[12px] leading-relaxed ${m.role === "user" ? "bg-purple/20 text-ink" : "border border-line bg-surface-2"}`}>
                {m.content}
              </div>
            </div>
          ))
        )}
        {sending ? <div className="flex items-center gap-2 text-[11px] text-muted"><Loader2 className="size-3.5 animate-spin" /> Reading your workspace data…</div> : null}
        <div ref={endRef} />
      </div>

      {error ? <div className="mx-4 mb-2 rounded-lg border border-rose/40 bg-rose/10 px-3 py-2 text-[11px] text-rose">{error}</div> : null}

      <form
        className="flex items-center gap-2 border-t border-line p-3"
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
      >
        <input
          className="input h-9"
          placeholder={configured ? "Ask about rankings, audits, campaigns or content…" : "OpenAI not configured"}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={!configured || sending}
        />
        <button className="btn btn-primary h-9 px-3" type="submit" disabled={!configured || sending || !input.trim()}>
          {sending ? <Loader2 className="size-4 animate-spin" /> : <SendHorizontal className="size-4" />}
        </button>
      </form>
    </div>
  );
}
