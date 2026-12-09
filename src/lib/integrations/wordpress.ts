import "server-only";
import { db } from "../db";
import { decrypt, encrypt } from "../crypto";

export type WordPressConfig = { username: string; appPassword: string };

export async function getWordPressConfig(websiteId: string): Promise<{ baseUrl: string; config: WordPressConfig } | null> {
  const website = await db.website.findUnique({ where: { id: websiteId }, include: { integrations: true } });
  if (!website) return null;
  const integration = website.integrations.find((i) => i.kind === "wordpress" && i.status === "connected");
  if (!integration) return null;
  try {
    const parsed = JSON.parse(decrypt(integration.config)) as { baseUrl: string; username: string; appPassword: string };
    return { baseUrl: parsed.baseUrl, config: { username: parsed.username, appPassword: parsed.appPassword } };
  } catch {
    return null;
  }
}

export function storeWordPressConfig(baseUrl: string, config: WordPressConfig): string {
  return encrypt(JSON.stringify({ baseUrl, ...config }));
}

export async function wpCall(baseUrl: string, config: WordPressConfig, path: string, init: RequestInit = {}) {
  const res = await fetch(`${baseUrl.replace(/\/$/, "")}/wp-json${path}`, {
    ...init,
    headers: {
      authorization: `Basic ${Buffer.from(`${config.username}:${config.appPassword}`).toString("base64")}`,
      "content-type": "application/json",
      ...(init.headers ?? {}),
    },
    signal: AbortSignal.timeout(20_000),
  });
  const text = await res.text();
  let json: unknown = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = text.slice(0, 500);
  }
  return { ok: res.ok, status: res.status, data: json };
}
