import { describe, expect, it } from "vitest";
import {
  buildAnalysis,
  contentBriefs,
  discoveryActions,
  orphanCandidates,
  quickWins,
  referralLinks,
  sitemapXml,
  socialDrafts,
  toOrganicPages,
  type OrganicPage,
} from "../src/lib/organic/plan";
import type { CrawlResult, CrawledPage } from "../src/lib/seo/crawler";

function page(overrides: Partial<CrawledPage> = {}): CrawledPage {
  return {
    url: "https://example.org/",
    statusCode: 200,
    contentType: "text/html",
    title: "Example Organisation — Community Programs in Kenya",
    metaDescription: "Example meta description.",
    h1: "Welcome to Example",
    h1Count: 1,
    h2Count: 2,
    wordCount: 500,
    canonical: "https://example.org/",
    robotsMeta: null,
    viewport: true,
    imagesMissingAlt: 0,
    internalLinks: 0,
    externalLinks: 0,
    internalHrefs: [],
    brokenLinks: [],
    structuredData: false,
    ogTitle: null,
    hreflang: [],
    loadMs: 300,
    crawlDepth: 0,
    contentHash: "h",
    ...overrides,
  };
}

function crawl(overrides: Partial<CrawlResult> = {}): CrawlResult {
  return {
    startUrl: "https://example.org/",
    finalUrl: "https://example.org/",
    pages: [page()],
    robotsTxt: "User-agent: *\nAllow: /",
    robotsStatus: 200,
    sitemapFound: true,
    sitemapIndex: false,
    sitemapUrls: [],
    https: true,
    redirectChain: ["https://example.org/"],
    errors: [],
    ...overrides,
  };
}

function organic(overrides: Partial<OrganicPage> = {}): OrganicPage {
  return {
    url: "https://example.org/about",
    title: "About us",
    h1: "About Example",
    metaDescription: "About page",
    wordCount: 400,
    h2Count: 2,
    inbound: 3,
    outbound: 1,
    statusCode: 200,
    noindex: false,
    jsShell: false,
    ...overrides,
  };
}

describe("organic plan", () => {
  it("counts inbound internal links from crawl edges", () => {
    const pages = toOrganicPages([
      page({ url: "https://example.org/", internalHrefs: ["https://example.org/about"] }),
      page({ url: "https://example.org/about", internalHrefs: ["https://example.org/"] }),
      page({ url: "https://example.org/team", internalHrefs: [] }),
    ]);
    const byUrl = Object.fromEntries(pages.map((p) => [p.url, p]));
    expect(byUrl["https://example.org/about"].inbound).toBe(1);
    expect(byUrl["https://example.org/"].inbound).toBe(1);
    expect(byUrl["https://example.org/team"].inbound).toBe(0);
  });

  it("flags quick wins for missing title, H1 and thin content", () => {
    const wins = quickWins([organic({ url: "https://example.org/x", title: null, h1: null, wordCount: 10 })]);
    expect(wins).toHaveLength(1);
    const codes = wins[0].issues.map((i) => i.code);
    expect(codes).toContain("title");
    expect(codes).toContain("h1");
    expect(codes).toContain("thin");
  });

  it("marks a query covered only when a substantial page matches", () => {
    const pages = [organic({ url: "https://example.org/about-us", title: "About us Kenya programs", h1: "About us" })];
    const [covered, gap] = contentBriefs(["about us kenya programs", "community health volunteers"], pages);
    expect(gap.covered).toBe(false);
    expect(gap.matchedUrl).toBeNull();
    expect(covered.covered).toBe(true);
    expect(covered.matchedUrl).toBe("https://example.org/about-us");
  });

  it("keeps generated titles and descriptions within SERP limits", () => {
    const [brief] = contentBriefs(["a very long target query about community health programs for vulnerable families in kisumu east kenya"], []);
    expect(brief.title.length).toBeLessThanOrEqual(60);
    expect(brief.metaDescription.length).toBeLessThanOrEqual(158);
    expect(brief.outline.length).toBeGreaterThan(2);
  });

  it("escapes XML and de-duplicates sitemap URLs", () => {
    const xml = sitemapXml(["https://example.org/?a=1&b=2", "https://example.org/?a=1&b=2", "https://example.org/about"], "2026-12-09");
    expect(xml).toContain("&amp;b=2");
    expect(xml.match(/<url>/g)).toHaveLength(2);
    expect(xml).toContain("<lastmod>2026-12-09</lastmod>");
  });

  it("builds tracked social drafts per network", () => {
    const drafts = socialDrafts(organic(), "Example", "organic-social");
    expect(drafts.map((d) => d.network)).toContain("Facebook");
    for (const d of drafts) {
      const url = new URL(d.url);
      expect(url.searchParams.get("utm_medium")).toBe("social");
      expect(url.searchParams.get("utm_campaign")).toBe("organic-social");
    }
  });

  it("builds referral links keyed by partner slug", () => {
    const [link] = referralLinks("https://example.org/", "referral-c1", ["Local Directory"]);
    const url = new URL(link.url);
    expect(url.searchParams.get("utm_source")).toBe("local-directory");
    expect(url.searchParams.get("utm_campaign")).toBe("referral-c1");
  });

  it("finds sitemap URLs that no crawled page links to", () => {
    const crawlPages = [page({ url: "https://example.org/", internalHrefs: ["https://example.org/about"] })];
    const orphans = orphanCandidates(
      ["https://example.org/", "https://example.org/about", "https://example.org/hidden"],
      crawlPages,
      "https://example.org/"
    );
    expect(orphans).toEqual(["https://example.org/hidden"]);
  });

  it("detects a JavaScript-only shell from the crawl", () => {
    const analysis = buildAnalysis(
      crawl({ pages: [page({ wordCount: 0, h1Count: 0 })], sitemapFound: false, sitemapUrls: [] })
    );
    expect(analysis.discovery.jsShell).toBe(true);
    const actions = discoveryActions(analysis.discovery);
    expect(actions.find((a) => a.label === "Server-visible content")?.done).toBe(false);
    expect(actions.find((a) => a.label === "XML sitemap present")?.done).toBe(false);
  });
});
