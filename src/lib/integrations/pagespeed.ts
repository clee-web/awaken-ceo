import "server-only";

export type PageSpeedResult = {
  performance: number;
  accessibility: number;
  bestPractices: number;
  seo: number;
  lcpMs: number | null;
  cls: number | null;
  inpMs: number | null;
  fcpMs: number | null;
  speedIndexMs: number | null;
};

export function pagespeedConfigured(): boolean {
  return !!process.env.PAGESPEED_API_KEY;
}

export async function fetchPageSpeed(url: string): Promise<PageSpeedResult | null> {
  const key = process.env.PAGESPEED_API_KEY;
  if (!key) return null;
  const api = new URL("https://www.googleapis.com/pagespeedonline/v5/runPagespeed");
  api.searchParams.set("url", url);
  api.searchParams.set("key", key);
  api.searchParams.set("strategy", "mobile");
  for (const c of ["performance", "accessibility", "best-practices", "seo"]) api.searchParams.append("category", c);
  const res = await fetch(api, { signal: AbortSignal.timeout(60_000) });
  if (!res.ok) {
    throw new Error(`PageSpeed Insights API returned HTTP ${res.status}`);
  }
  const json = (await res.json()) as {
    lighthouseResult?: { categories?: Record<string, { score: number }>; audits?: Record<string, { numericValue?: number }> };
  };
  const cats = json.lighthouseResult?.categories ?? {};
  const audits = json.lighthouseResult?.audits ?? {};
  const pct = (s?: number) => Math.round((s ?? 0) * 100);
  return {
    performance: pct(cats.performance?.score),
    accessibility: pct(cats.accessibility?.score),
    bestPractices: pct(cats["best-practices"]?.score),
    seo: pct(cats.seo?.score),
    lcpMs: audits["largest-contentful-paint"]?.numericValue ?? null,
    cls: audits["cumulative-layout-shift"]?.numericValue ?? null,
    inpMs: audits["interaction-to-next-paint"]?.numericValue ?? null,
    fcpMs: audits["first-contentful-paint"]?.numericValue ?? null,
    speedIndexMs: audits["speed-index"]?.numericValue ?? null,
  };
}
