import "server-only";
import dns from "node:dns/promises";
import net from "node:net";

const BLOCKED_V4 = [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
] as const;

function ipv4ToInt(ip: string): number {
  return ip.split(".").reduce((acc, part) => (acc << 8) + Number(part), 0) >>> 0;
}

function isBlockedV4(ip: string): boolean {
  const addr = ipv4ToInt(ip);
  return BLOCKED_V4.some(([base, bits]) => {
    const mask = (~0 << (32 - bits)) >>> 0;
    return (addr & mask) === (ipv4ToInt(base) & mask);
  });
}

function isBlockedV6(ip: string): boolean {
  const lower = ip.toLowerCase();
  if (lower === "::" || lower === "::1") return true;
  if (lower.startsWith("fc") || lower.startsWith("fd")) return true; // unique local
  if (lower.startsWith("fe8") || lower.startsWith("fe9") || lower.startsWith("fea") || lower.startsWith("feb")) return true; // link-local
  if (lower.startsWith("::ffff:")) {
    const v4 = lower.slice(7);
    if (net.isIPv4(v4)) return isBlockedV4(v4);
  }
  return false;
}

export class UnsafeUrlError extends Error {}

export async function assertSafeUrl(raw: string, opts: { allowPorts?: number[] } = {}): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new UnsafeUrlError(`Invalid URL: ${raw}`);
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new UnsafeUrlError("Only http and https URLs can be crawled.");
  }
  const allowPorts = opts.allowPorts ?? [80, 443];
  const port = url.port ? Number(url.port) : url.protocol === "https:" ? 443 : 80;
  if (!allowPorts.includes(port)) {
    throw new UnsafeUrlError(`Port ${port} is not allowed for crawling.`);
  }
  const host = url.hostname.toLowerCase();
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) {
    throw new UnsafeUrlError("Local and internal hosts cannot be crawled.");
  }
  if (net.isIP(host)) {
    if (net.isIPv4(host) ? isBlockedV4(host) : isBlockedV6(host)) {
      throw new UnsafeUrlError(`Private or reserved IP addresses cannot be crawled (${host}).`);
    }
  } else {
    let records: { address: string; family: number }[];
    try {
      records = await dns.lookup(host, { all: true, verbatim: true });
    } catch {
      throw new UnsafeUrlError(`Domain could not be resolved: ${host}`);
    }
    for (const rec of records) {
      const blocked = rec.family === 4 ? isBlockedV4(rec.address) : isBlockedV6(rec.address);
      if (blocked) {
        throw new UnsafeUrlError(`Domain resolves to a private address and cannot be crawled (${host}).`);
      }
    }
  }
  return url;
}

export type SafeFetchResult = {
  status: number;
  finalUrl: string;
  headers: Headers;
  body: string;
  redirects: string[];
  elapsedMs: number;
};

export async function safeFetchHtml(
  raw: string,
  opts: { timeoutMs?: number; maxBytes?: number; maxRedirects?: number; userAgent?: string } = {}
): Promise<SafeFetchResult> {
  const maxBytes = opts.maxBytes ?? 2_000_000;
  const maxRedirects = opts.maxRedirects ?? 5;
  const timeoutMs = opts.timeoutMs ?? 15_000;
  const started = Date.now();
  let current = (await assertSafeUrl(raw)).toString();
  const redirects: string[] = [];

  for (let hop = 0; hop <= maxRedirects; hop++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let res: Response;
    try {
      res = await fetch(current, {
        redirect: "manual",
        signal: controller.signal,
        headers: {
          "user-agent": opts.userAgent ?? "AwakenSEOBot/1.0 (+https://awakentechnology.com/bot)",
          accept: "text/html,application/xhtml+xml",
        },
      });
    } finally {
      clearTimeout(timer);
    }

    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get("location");
      if (!loc) {
        return { status: res.status, finalUrl: current, headers: res.headers, body: "", redirects, elapsedMs: Date.now() - started };
      }
      const next = new URL(loc, current).toString();
      await assertSafeUrl(next);
      redirects.push(next);
      current = next;
      if (res.body) await res.body.cancel().catch(() => {});
      continue;
    }

    const reader = res.body?.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    if (reader) {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > maxBytes) {
          reader.cancel().catch(() => {});
          break;
        }
        chunks.push(value);
      }
    }
    const buf = Buffer.concat(chunks.map((c) => Buffer.from(c)));
    return {
      status: res.status,
      finalUrl: current,
      headers: res.headers,
      body: buf.toString("utf8"),
      redirects,
      elapsedMs: Date.now() - started,
    };
  }
  throw new UnsafeUrlError("Too many redirects.");
}

export async function fetchRobotsTxt(baseUrl: string): Promise<string | null> {
  try {
    const u = new URL("/robots.txt", baseUrl);
    const res = await safeFetchHtml(u.toString(), { maxBytes: 200_000, timeoutMs: 8000 });
    if (res.status !== 200) return null;
    return res.body;
  } catch {
    return null;
  }
}

export function robotsAllows(robots: string | null, path: string, ua = "awakenseobot"): boolean {
  if (!robots) return true;
  const lines = robots.split(/\r?\n/).map((l) => l.trim());
  let appliesToUs = false;
  let appliesToAll = false;
  const rules: { allow: boolean; path: string }[] = [];
  for (const line of lines) {
    if (!line || line.startsWith("#")) continue;
    const [rawKey, ...rest] = line.split(":");
    const key = rawKey.trim().toLowerCase();
    const value = rest.join(":").trim();
    if (key === "user-agent") {
      const agent = value.toLowerCase();
      appliesToUs = agent !== "*" && ua.includes(agent);
      appliesToAll = agent === "*";
    } else if ((key === "allow" || key === "disallow") && (appliesToUs || appliesToAll)) {
      if (value) rules.push({ allow: key === "allow", path: value });
    }
  }
  const matches = rules.filter((r) => path.startsWith(r.path.replace(/\*.*$/, "")));
  if (matches.length === 0) return true;
  const longest = matches.sort((a, b) => b.path.length - a.path.length)[0];
  return longest.allow;
}
