import type { CrawledPage, CrawlResult } from "./crawler";

export type Issue = {
  pageUrl: string | null;
  category: "technical" | "onpage" | "content" | "performance";
  severity: "critical" | "high" | "medium" | "low";
  code: string;
  title: string;
  detail: string;
};

/**
 * Scoring model (documented, deterministic):
 * Each category starts at 100. Every finding deducts its documented weight from
 * its category, saturating at 0. Weights are per-occurrence with a per-rule cap.
 * Overall = technical*0.35 + onpage*0.35 + content*0.15 + performance*0.15.
 * When performance data is unavailable the performance weight is redistributed
 * proportionally across the other three categories.
 */
export const SCORE_WEIGHTS: Record<string, { category: Issue["category"]; weight: number; cap: number }> = {
  http_error: { category: "technical", weight: 10, cap: 40 },
  not_https: { category: "technical", weight: 15, cap: 15 },
  redirect_chain: { category: "technical", weight: 2, cap: 10 },
  missing_robots_txt: { category: "technical", weight: 5, cap: 5 },
  missing_sitemap: { category: "technical", weight: 5, cap: 5 },
  noindex_page: { category: "technical", weight: 4, cap: 20 },
  missing_viewport: { category: "technical", weight: 6, cap: 24 },
  deep_crawl: { category: "technical", weight: 1, cap: 5 },
  broken_internal_link: { category: "technical", weight: 2, cap: 20 },
  broken_external_link: { category: "technical", weight: 0.5, cap: 5 },
  missing_title: { category: "onpage", weight: 10, cap: 60 },
  long_title: { category: "onpage", weight: 2, cap: 12 },
  missing_meta_description: { category: "onpage", weight: 6, cap: 36 },
  long_meta_description: { category: "onpage", weight: 1.5, cap: 9 },
  missing_h1: { category: "onpage", weight: 8, cap: 40 },
  multiple_h1: { category: "onpage", weight: 3, cap: 15 },
  missing_canonical: { category: "onpage", weight: 2, cap: 12 },
  image_missing_alt: { category: "onpage", weight: 0.5, cap: 10 },
  duplicate_title: { category: "onpage", weight: 4, cap: 16 },
  duplicate_meta_description: { category: "onpage", weight: 2, cap: 10 },
  missing_og_title: { category: "onpage", weight: 1, cap: 6 },
  missing_structured_data: { category: "onpage", weight: 2, cap: 2 },
  thin_content: { category: "content", weight: 3, cap: 30 },
  duplicate_content: { category: "content", weight: 5, cap: 25 },
  low_readability: { category: "content", weight: 1, cap: 8 },
  poor_vitals: { category: "performance", weight: 10, cap: 40 },
};

function fleschReadingEase(text: string): number {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length < 40) return 100;
  const sentences = Math.max(1, (text.match(/[.!?]+/g) ?? []).length);
  const syllables = words.reduce((acc, w) => acc + Math.max(1, (w.toLowerCase().match(/[aeiouy]+/g) ?? []).length), 0);
  return 206.835 - 1.015 * (words.length / sentences) - 84.6 * (syllables / words.length);
}

export function analyzeCrawl(crawl: CrawlResult): { issues: Issue[]; scores: { overall: number; technical: number; onpage: number; content: number; breakdown: Record<string, number> } } {
  const issues: Issue[] = [];
  const add = (code: keyof typeof SCORE_WEIGHTS, pageUrl: string | null, title: string, detail: string) => {
    issues.push({ pageUrl, category: SCORE_WEIGHTS[code].category, severity: severityFor(code), code, title, detail });
  };

  if (!crawl.https) add("not_https", crawl.finalUrl, "Site is not served over HTTPS", "The crawl started on an http:// URL. HTTPS is required for trust, security and ranking signals.");
  if (crawl.robotsStatus === 0) add("missing_robots_txt", null, "robots.txt not found", "No reachable robots.txt was found at /robots.txt.");
  if (!crawl.sitemapFound) add("missing_sitemap", null, "XML sitemap not found", "No sitemap.xml with <urlset> or <sitemapindex> was found at /sitemap.xml.");
  for (const chain of crawl.redirectChain.length > 1 ? [crawl.redirectChain] : []) {
    add("redirect_chain", crawl.startUrl, "Redirect chain detected", `The start URL redirects through ${chain.length} hops: ${chain.join(" → ")}`);
  }
  for (const err of crawl.errors) {
    if (err.startsWith("Redirect chain")) add("redirect_chain", null, "Redirect chain detected", err);
  }

  const titleSeen = new Map<string, string>();
  const metaSeen = new Map<string, string>();
  const contentSeen = new Map<string, string>();

  for (const p of crawl.pages) {
    if (p.statusCode === 0) {
      add("http_error", p.url, "Page could not be fetched", `The crawler could not fetch this URL (network error or blocked host).`);
      continue;
    }
    if (p.statusCode >= 400) add("http_error", p.url, `Page returns HTTP ${p.statusCode}`, "Error responses on linked URLs hurt crawling and user experience.");

    if ((p.robotsMeta ?? "").toLowerCase().includes("noindex")) {
      add("noindex_page", p.url, "Page is marked noindex", "The robots meta directive prevents this page from being indexed.");
    }
    if (!p.viewport) add("missing_viewport", p.url, "Missing mobile viewport meta tag", "Without a viewport meta tag, the page renders poorly on mobile devices.");
    if (p.crawlDepth > 3) add("deep_crawl", p.url, "Page is deeply buried", `Page requires ${p.crawlDepth} clicks from the homepage.`);
    for (const link of p.brokenLinks) {
      if (link.external) add("broken_external_link", p.url, "Broken external link", `${link.url} responded with status ${link.status || "network error"}.`);
      else add("broken_internal_link", p.url, "Broken internal link", `${link.url} responded with status ${link.status || "network error"}.`);
    }

    if (!p.title) add("missing_title", p.url, "Missing page title", "Every page needs a unique, descriptive <title>.");
    else {
      if (p.title.length > 60) add("long_title", p.url, "Title is too long", `Title is ${p.title.length} characters; keep it under ~60 to avoid truncation.`);
      const prev = titleSeen.get(p.title);
      if (prev) add("duplicate_title", p.url, "Duplicate page title", `Same title as ${prev}.`);
      else titleSeen.set(p.title, p.url);
    }

    if (!p.metaDescription) add("missing_meta_description", p.url, "Missing meta description", "Add a concise description of the page for search snippets.");
    else {
      if (p.metaDescription.length > 160) add("long_meta_description", p.url, "Meta description is too long", `Description is ${p.metaDescription.length} characters; keep it under ~160.`);
      const prev = metaSeen.get(p.metaDescription);
      if (prev) add("duplicate_meta_description", p.url, "Duplicate meta description", `Same description as ${prev}.`);
      else metaSeen.set(p.metaDescription, p.url);
    }

    if (p.h1Count === 0) add("missing_h1", p.url, "Missing H1 heading", "The page has no H1. Use exactly one clear H1.");
    if (p.h1Count > 1) add("multiple_h1", p.url, "Multiple H1 headings", `The page contains ${p.h1Count} H1 headings.`);
    if (!p.canonical) add("missing_canonical", p.url, "Missing canonical tag", "Add a rel=canonical link to declare the preferred URL.");
    if (p.imagesMissingAlt > 0) add("image_missing_alt", p.url, "Images without alt text", `${p.imagesMissingAlt} image(s) are missing alt attributes.`);
    if (!p.ogTitle) add("missing_og_title", p.url, "Missing Open Graph title", "Add og:title so social shares render correctly.");
    if (!p.structuredData) add("missing_structured_data", p.url, "No structured data", "No JSON-LD structured data was found on this page.");

    if (p.wordCount < 300) add("thin_content", p.url, "Thin content", `Page has ~${p.wordCount} words. Pages under 300 words rarely satisfy search intent.`);
    if (p.contentHash) {
      const prev = contentSeen.get(p.contentHash);
      if (prev) add("duplicate_content", p.url, "Duplicate page content", `Main content duplicates ${prev}.`);
      else contentSeen.set(p.contentHash, p.url);
    }
    const readable = fleschReadingEase(p.title ? `${p.title}. ${p.h1 ?? ""}` : p.h1 ?? "");
    if (p.wordCount >= 120 && readable < 30) {
      add("low_readability", p.url, "Low readability score", `Flesch reading ease ${readable.toFixed(0)} — aim for 40+ for easier reading.`);
    }
  }

  // Category scoring with per-rule caps.
  const perRuleCount: Record<string, number> = {};
  for (const issue of issues) {
    perRuleCount[issue.code] = (perRuleCount[issue.code] ?? 0) + 1;
  }
  const deductions: Record<string, number> = {};
  for (const [code, count] of Object.entries(perRuleCount)) {
    const rule = SCORE_WEIGHTS[code];
    deductions[code] = Math.min(count * rule.weight, rule.cap);
  }
  const byCategory: Record<string, number> = { technical: 0, onpage: 0, content: 0, performance: 0 };
  for (const [code, amount] of Object.entries(deductions)) {
    byCategory[SCORE_WEIGHTS[code].category] += amount;
  }
  const technical = Math.max(0, Math.round(100 - byCategory.technical));
  const onpage = Math.max(0, Math.round(100 - byCategory.onpage));
  const content = Math.max(0, Math.round(100 - byCategory.content));
  const perfDeductions = byCategory.performance;
  const breakout: Record<string, number> = {
    technical_deduction: byCategory.technical,
    onpage_deduction: byCategory.onpage,
    content_deduction: byCategory.content,
  };
  // Without measured performance data the 15% performance weight is redistributed
  // proportionally over technical/on-page/content (never assumed perfect).
  const overall = Math.round((technical * 0.35 + onpage * 0.35 + content * 0.15) / 0.85);

  return {
    issues,
    scores: { overall, technical, onpage, content, breakdown: breakout },
  };
}

function severityFor(code: string): Issue["severity"] {
  switch (code) {
    case "http_error":
    case "not_https":
    case "missing_title":
    case "missing_h1":
    case "broken_internal_link":
      return "critical";
    case "missing_meta_description":
    case "multiple_h1":
    case "thin_content":
    case "duplicate_content":
    case "duplicate_title":
    case "missing_viewport":
    case "noindex_page":
      return "high";
    case "missing_canonical":
    case "image_missing_alt":
    case "long_title":
    case "missing_sitemap":
    case "missing_robots_txt":
    case "redirect_chain":
    case "poor_vitals":
      return "medium";
    default:
      return "low";
  }
}
