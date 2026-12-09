import "server-only";
import { db } from "../db";

export type KeywordIdea = {
  phrase: string;
  volume: number | null;
  cpcCents: number | null;
  competition: number | null;
  difficulty: number | null;
  intent: string | null;
};

export function dataForSeoConfigured(): boolean {
  return !!(process.env.DATAFORSEO_LOGIN && process.env.DATAFORSEO_PASSWORD);
}

/**
 * Real keyword data from DataForSEO (Google Ads Keywords For Keywords live endpoint).
 * Volume and CPC come from the provider; fields the provider does not return are
 * left null and surfaced as unavailable rather than estimated.
 */
export async function keywordIdeas(seed: string, opts: { country?: string; language?: string; limit?: number } = {}): Promise<KeywordIdea[]> {
  const login = process.env.DATAFORSEO_LOGIN;
  const password = process.env.DATAFORSEO_PASSWORD;
  if (!login || !password) {
    throw new Error("Keyword provider is not configured. Set DATAFORSEO_LOGIN and DATAFORSEO_PASSWORD to enable real keyword data.");
  }
  const started = Date.now();
  const res = await fetch("https://api.dataforseo.com/v3/keywords_data/google_ads/keywords_for_keywords/live", {
    method: "POST",
    headers: {
      authorization: `Basic ${Buffer.from(`${login}:${password}`).toString("base64")}`,
      "content-type": "application/json",
    },
    body: JSON.stringify([
      {
        keywords: [seed],
        location_name: countryName(opts.country ?? "US"),
        language_name: languageName(opts.language ?? "en"),
        include_adult_keywords: false,
        sort_by: "search_volume",
      },
    ]),
    signal: AbortSignal.timeout(45_000),
  });
  void db.apiLog.create({ data: { provider: "dataforseo", method: "POST", path: "keywords_for_keywords", status: res.status, durationMs: Date.now() - started } }).catch(() => {});
  const json = (await res.json().catch(() => ({}))) as {
    status_message?: string;
    tasks?: { status_message?: string; result?: { keyword?: string; search_volume?: number; cpc?: number; competition?: number }[] }[];
  };
  if (!res.ok) throw new Error(`DataForSEO API error: ${json.status_message ?? `HTTP ${res.status}`}`);
  const task = json.tasks?.[0];
  if (!task) throw new Error("DataForSEO returned no task.");
  if (task.status_message && task.status_message !== "Ok.") throw new Error(`DataForSEO: ${task.status_message}`);
  const limit = opts.limit ?? 50;
  return (task.result ?? []).slice(0, limit).map((r) => ({
    phrase: r.keyword ?? "",
    volume: typeof r.search_volume === "number" ? r.search_volume : null,
    cpcCents: typeof r.cpc === "number" ? Math.round(r.cpc * 100) : null,
    competition: typeof r.competition === "number" ? r.competition : null,
    difficulty: null,
    intent: null,
  }));
}

/** SERP ranking observation via SerpApi (Google organic results). */
export async function rankCheck(keyword: string, domain: string, opts: { country?: string; location?: string; device?: string } = {}): Promise<{ position: number | null; url: string | null; features: string[]; checked: boolean }> {
  const key = process.env.SERPAPI_KEY;
  if (!key) throw new Error("Rank tracking provider is not configured. Set SERPAPI_KEY to capture real search rankings.");
  const url = new URL("https://serpapi.com/search.json");
  url.searchParams.set("engine", "google");
  url.searchParams.set("q", keyword);
  url.searchParams.set("num", "100");
  url.searchParams.set("gl", (opts.country ?? "US").toLowerCase());
  if (opts.location) url.searchParams.set("location", opts.location);
  if (opts.device === "mobile") url.searchParams.set("device", "mobile");
  url.searchParams.set("api_key", key);
  const started = Date.now();
  const res = await fetch(url, { signal: AbortSignal.timeout(45_000) });
  void db.apiLog.create({ data: { provider: "serpapi", method: "GET", path: "search", status: res.status, durationMs: Date.now() - started } }).catch(() => {});
  const json = (await res.json().catch(() => ({}))) as {
    error?: string;
    organic_results?: { position?: number; link?: string; displayed_link?: string }[];
    answer_box?: unknown;
    knowledge_graph?: unknown;
    local_results?: unknown;
  };
  if (!res.ok || json.error) throw new Error(`SerpApi error: ${json.error ?? `HTTP ${res.status}`}`);
  const cleanDomain = domain.replace(/^https?:\/\//, "").replace(/^www\./, "").split("/")[0];
  const results = json.organic_results ?? [];
  const hit = results.find((r) => {
    const host = (r.link ?? "").replace(/^https?:\/\//, "").replace(/^www\./, "").split("/")[0];
    return host === cleanDomain || host.endsWith(`.${cleanDomain}`) || cleanDomain.endsWith(`.${host}`);
  });
  const features: string[] = [];
  if (json.answer_box) features.push("answer_box");
  if (json.knowledge_graph) features.push("knowledge_graph");
  if (json.local_results) features.push("local_pack");
  return { position: hit?.position ?? null, url: hit?.link ?? null, features, checked: true };
}

function countryName(code: string): string {
  const map: Record<string, string> = {
    US: "United States", GB: "United Kingdom", KE: "Kenya", CA: "Canada", AU: "Australia", DE: "Germany",
    FR: "France", IN: "India", NG: "Nigeria", ZA: "South Africa", AE: "United Arab Emirates", ES: "Spain",
  };
  return map[code.toUpperCase()] ?? "United States";
}

function languageName(code: string): string {
  const map: Record<string, string> = { en: "English", fr: "French", de: "German", es: "Spanish", sw: "Swahili", pt: "Portuguese" };
  return map[code.toLowerCase()] ?? "English";
}

export type BacklinkRow = {
  sourceUrl: string;
  targetUrl: string;
  anchorText: string | null;
  nofollow: boolean;
  domainRating: number | null;
};

/** Real backlink rows from DataForSEO's Backlinks API. */
export async function fetchBacklinks(domain: string, limit = 100): Promise<BacklinkRow[]> {
  const login = process.env.DATAFORSEO_LOGIN;
  const password = process.env.DATAFORSEO_PASSWORD;
  if (!login || !password) throw new Error("Backlink provider is not configured. Set DATAFORSEO_LOGIN and DATAFORSEO_PASSWORD.");
  const res = await fetch("https://api.dataforseo.com/v3/backlinks/backlinks/live", {
    method: "POST",
    headers: {
      authorization: `Basic ${Buffer.from(`${login}:${password}`).toString("base64")}`,
      "content-type": "application/json",
    },
    body: JSON.stringify([{ target: domain, limit, mode: "as_is", order_by: ["rank,desc"] }]),
    signal: AbortSignal.timeout(60_000),
  });
  const json = (await res.json().catch(() => ({}))) as {
    status_message?: string;
    tasks?: {
      status_message?: string;
      result?: {
        items?: {
          url_from?: string;
          url_to?: string;
          domain_from_rank?: number;
          anchor?: string;
          dofollow?: boolean;
        }[];
      }[];
    }[];
  };
  if (!res.ok) throw new Error(`DataForSEO backlinks error: ${json.status_message ?? `HTTP ${res.status}`}`);
  const task = json.tasks?.[0];
  if (!task) throw new Error("DataForSEO returned no backlink task.");
  if (task.status_message && task.status_message !== "Ok.") throw new Error(`DataForSEO backlinks: ${task.status_message}`);
  return (task.result?.[0]?.items ?? []).map((i) => ({
    sourceUrl: i.url_from ?? "",
    targetUrl: i.url_to ?? "",
    anchorText: i.anchor ?? null,
    nofollow: i.dofollow === false,
    domainRating: typeof i.domain_from_rank === "number" ? i.domain_from_rank : null,
  })).filter((r) => r.sourceUrl);
}
