import { describe, expect, it } from "vitest";
import { analyzeCrawl, SCORE_WEIGHTS } from "../src/lib/seo/analyze";
import type { CrawlResult, CrawledPage } from "../src/lib/seo/crawler";

function page(overrides: Partial<CrawledPage> = {}): CrawledPage {
  return {
    url: "https://example.com/",
    statusCode: 200,
    contentType: "text/html",
    title: "Example — a sufficiently descriptive and unique page title",
    metaDescription: "A concise meta description that explains this page in fewer than one hundred and sixty characters.",
    h1: "Welcome",
    h1Count: 1,
    h2Count: 3,
    wordCount: 600,
    canonical: "https://example.com/",
    robotsMeta: null,
    viewport: true,
    imagesMissingAlt: 0,
    internalLinks: 5,
    externalLinks: 2,
    internalHrefs: [],
    brokenLinks: [],
    structuredData: true,
    ogTitle: "Example",
    hreflang: [],
    loadMs: 400,
    crawlDepth: 0,
    contentHash: "hash-a",
    ...overrides,
  };
}

function crawl(overrides: Partial<CrawlResult> = {}): CrawlResult {
  return {
    startUrl: "https://example.com/",
    finalUrl: "https://example.com/",
    pages: [page()],
    robotsTxt: "User-agent: *\nAllow: /",
    robotsStatus: 200,
    sitemapFound: true,
    sitemapIndex: false,
    sitemapUrls: [],
    https: true,
    redirectChain: ["https://example.com/"],
    errors: [],
    ...overrides,
  };
}

describe("analyzeCrawl scoring", () => {
  it("scores a fully compliant site at 100 with no issues", () => {
    const result = analyzeCrawl(crawl());
    expect(result.issues).toHaveLength(0);
    expect(result.scores).toMatchObject({ overall: 100, technical: 100, onpage: 100, content: 100 });
  });

  it("deducts documented weights for missing title, description and H1", () => {
    const result = analyzeCrawl(crawl({ pages: [page({ title: null, metaDescription: null, h1: null, h1Count: 0, canonical: null, ogTitle: null, structuredData: false })] }));
    const codes = result.issues.map((i) => i.code).sort();
    expect(codes).toEqual(["missing_canonical", "missing_h1", "missing_meta_description", "missing_og_title", "missing_structured_data", "missing_title"].sort());
    expect(result.scores.technical).toBe(100);
    expect(result.scores.onpage).toBe(100 - 10 - 6 - 8 - 2 - 1 - 2);
    expect(result.scores.content).toBe(100);
  });

  it("redistributes the unmeasured performance weight instead of assuming 100", () => {
    const result = analyzeCrawl(crawl({ pages: [page({ title: null, metaDescription: null, h1: null }) ] }));
    const { technical, onpage, content, overall } = result.scores;
    expect(overall).toBe(Math.round((technical * 0.35 + onpage * 0.35 + content * 0.15) / 0.85));
  });

  it("caps per-rule deductions", () => {
    const pages = Array.from({ length: 20 }, (_, i) =>
      page({ url: `https://example.com/p${i}`, title: null, metaDescription: `unique description number ${i} with plenty of characters to avoid duplicate detection` })
    );
    const result = analyzeCrawl(crawl({ pages }));
    const titleDeduction = result.issues.filter((i) => i.code === "missing_title").length * SCORE_WEIGHTS.missing_title.weight;
    expect(titleDeduction).toBeGreaterThan(SCORE_WEIGHTS.missing_title.cap);
    expect(result.scores.onpage).toBe(100 - SCORE_WEIGHTS.missing_title.cap);
  });

  it("flags non-HTTPS and missing robots.txt as technical issues", () => {
    const result = analyzeCrawl(crawl({ https: false, robotsStatus: 0 }));
    expect(result.issues.some((i) => i.code === "not_https")).toBe(true);
    expect(result.issues.some((i) => i.code === "missing_robots_txt")).toBe(true);
    expect(result.scores.technical).toBe(100 - SCORE_WEIGHTS.not_https.weight - SCORE_WEIGHTS.missing_robots_txt.weight);
  });
});
