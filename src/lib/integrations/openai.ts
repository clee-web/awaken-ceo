import "server-only";

export function openaiConfigured(): boolean {
  return !!process.env.OPENAI_API_KEY;
}

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

export async function chatCompletion(messages: ChatMessage[], opts: { maxTokens?: number; temperature?: number } = {}): Promise<{ content: string; model: string; tokens: number }> {
  const key = process.env.OPENAI_API_KEY;
  if (!key) {
    throw new Error("OpenAI is not configured. Set OPENAI_API_KEY on the server to enable AI features.");
  }
  const model = process.env.OPENAI_MODEL || "gpt-4o-mini";
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({
      model,
      messages,
      max_tokens: opts.maxTokens ?? 1200,
      temperature: opts.temperature ?? 0.4,
    }),
    signal: AbortSignal.timeout(90_000),
  });
  const json = (await res.json().catch(() => ({}))) as {
    error?: { message?: string };
    choices?: { message?: { content?: string } }[];
    usage?: { total_tokens?: number };
  };
  if (!res.ok) throw new Error(`OpenAI API error: ${json.error?.message ?? `HTTP ${res.status}`}`);
  const content = json.choices?.[0]?.message?.content;
  if (!content) throw new Error("OpenAI returned an empty response.");
  return { content, model, tokens: json.usage?.total_tokens ?? 0 };
}
