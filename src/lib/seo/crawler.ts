import "server-only";
import * as cheerio from "cheerio";
import crypto from "node:crypto";
import { safeFetchHtml, fetchRobotsTxt, robotsAllows, UnsafeUrlError } from "../net/ssrf";

export type CrawledPage = {
  url: string;
  statusCode: number;
  contentType: string | null;
  title: string | null;
  metaDescription: string | null;
  h1: string | null;
  h1Count: number;
  h2Count: number;
  wordCount: number;
  canonical: string | null;
  robotsMeta: string | null;
  viewport: boolean;
  imagesMissingAlt: number;
  internalLinks: number;
  externalLinks: number;
  internalHrefs: string[];
  brokenLinks: { url: string; status: number; external: boolean }[];
  structuredData: boolean;
  ogTitle: string | null;
  hreflang: string[];
  loadMs: number;
  crawlDepth: number;
  contentHash: string | null;
};

export type CrawlResult = {
  startUrl: string;
  finalUrl: string;
  pages: CrawledPage[];
  robotsTxt: string | null;
  robotsStatus: number;
  sitemapFound: boolean;
  sitemapIndex: boolean;
  sitemapUrls: string[];
  https: boolean;
  redirectChain: string[];
  errors: string[];
};

function normalizeUrl(base: string, href: string): string | null {
  try {
    const u = new URL(href, base);
    u.hash = "";
    for (const p of ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "fbclid", "gclid"]) {
      u.searchParams.delete(p);
    }
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    return u.toString();
  } catch {
    return null;
  }
}

function stripWww(host: string): string {
  return host.replace(/^www\./, "");
}

function extractPage(url: string, html: string, statusCode: number, contentType: string | null, depth: number, loadMs: number): CrawledPage {
  const $ = cheerio.load(html);
  const title = $("head > title").first().text().trim() || null;
  const metaDescription = ($('meta[name="description"]').attr("content") ?? "").trim() || null;
  const canonical = ($('link[rel="canonical"]').attr("href") ?? "").trim() || null;
  const robotsMeta = ($('meta[name="robots"]').attr("content") ?? "").trim() || null;
  const viewport = $('meta[name="viewport"]').length > 0;
  const h1s = $("h1");
  const h2Count = $("h2").length;
  let imagesMissingAlt = 0;
  $("img").each((_, el) => {
    const alt = $(el).attr("alt");
    if (alt === undefined || alt.trim() === "") imagesMissingAlt++;
  });
  const structuredData = $('script[type="application/ld+json"]').length > 0;
  const ogTitle = ($('meta[property="og:title"]').attr("content") ?? "").trim() || null;
  const hreflang: string[] = [];
  $('link[rel="alternate"][hreflang]').each((_, el) => {
    const v = $(el).attr("hreflang");
    if (v) hreflang.push(v);
  });

  $("script,style,noscript,template,svg").remove();
  const text = $("body").text().replace(/\s+/g, " ").trim();
  const wordCount = text ? text.split(" ").length : 0;

  let internalLinks = 0;
  let externalLinks = 0;
  const internalHrefs: string[] = [];
  const originHost = stripWww(new URL(url).hostname);
  $("a[href]").each((_, el) => {
    const href = $(el).attr("href");
    if (!href || href.startsWith("mailto:") || href.startsWith("tel:") || href.startsWith("javascript:")) return;
    const n = normalizeUrl(url, href);
    if (!n) return;
    if (stripWww(new URL(n).hostname) === originHost) {
      internalLinks++;
      internalHrefs.push(n);
    } else externalLinks++;
  });

  const contentHash = text.length > 50 ? crypto.createHash("md5").update(text.toLowerCase()).digest("hex") : null;

  return {
    url,
    statusCode,
    contentType,
    title,
    metaDescription,
    h1: h1s.first().text().trim() || null,
    h1Count: h1s.length,
    h2Count,
    wordCount,
    canonical,
    robotsMeta,
    viewport,
    imagesMissingAlt,
    internalLinks,
    externalLinks,
    internalHrefs,
    brokenLinks: [],
    structuredData,
    ogTitle,
    hreflang,
    loadMs,
    crawlDepth: depth,
    contentHash,
  };
}

async function checkLinks(pageUrl: string, html: string, maxChecks = 15): Promise<CrawledPage["brokenLinks"]> {
  const $ = cheerio.load(html);
  const seen = new Set<string>();
  const urls: { url: string; external: boolean }[] = [];
  const originHost = stripWww(new URL(pageUrl).hostname);
  $("a[href]").each((_, el) => {
    const href = $(el).attr("href");
    if (!href || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:") || href.startsWith("javascript:")) return;
    const n = normalizeUrl(pageUrl, href);
    if (!n || seen.has(n)) return;
    seen.add(n);
    if (urls.length < maxChecks) {
      urls.push({ url: n, external: stripWww(new URL(n).hostname) !== originHost });
    }
  });
  const broken: CrawledPage["brokenLinks"] = [];
  await Promise.all(
    urls.map(async ({ url, external }) => {
      try {
        const res = await safeFetchHtml(url, { timeoutMs: 8000, maxBytes: 40_000, maxRedirects: 3 });
        if (res.status >= 400) broken.push({ url, status: res.status, external });
      } catch {
        broken.push({ url, status: 0, external });
      }
    })
  );
  return broken;
}

export async function crawlSite(startUrl: string, opts: { maxPages?: number; maxDepth?: number; checkBrokenLinks?: boolean } = {}): Promise<CrawlResult> {
  const maxPages = opts.maxPages ?? 25;
  const maxDepth = opts.maxDepth ?? 4;
  const checkBrokenLinks = opts.checkBrokenLinks ?? true;
  const started = new URL(startUrl);
  const siteHost = stripWww(started.hostname);

  const first = await safeFetchHtml(started.toString());
  const finalUrl = first.finalUrl;
  const robotsTxt = await fetchRobotsTxt(finalUrl);
  const robotsStatus = robotsTxt === null ? 0 : 200;

  let sitemapFound = false;
  let sitemapIndex = false;
  let sitemapUrls: string[] = [];
  try {
    const sm = await safeFetchHtml(new URL("/sitemap.xml", finalUrl).toString(), { maxBytes: 200_000, timeoutMs: 8000 });
    sitemapIndex = sm.status === 200 && sm.body.includes("<sitemapindex");
    sitemapFound = sm.status === 200 && (sm.body.includes("<urlset") || sitemapIndex);
    if (sm.status === 200 && !sitemapIndex) {
      const locs = [...sm.body.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)]
        .map((m) => m[1].replace(/&amp;/g, "&"))
        .filter((u) => {
          try {
            return stripWww(new URL(u).hostname) === siteHost;
          } catch {
            return false;
          }
        });
      sitemapUrls = [...new Set(locs)].slice(0, 500);
    }
  } catch {
    sitemapFound = false;
  }

  const pages: CrawledPage[] = [];
  const errors: string[] = [];
  const seen = new Set<string>();
  const queue: { url: string; depth: number }[] = [{ url: finalUrl, depth: 0 }];
  seen.add(finalUrl);
  const redirectChain = first.redirects;

  const firstPagesCache = new Map<string, { html: string; statusCode: number; contentType: string | null; loadMs: number }>();
  firstPagesCache.set(finalUrl, {
    html: first.body,
    statusCode: first.status,
    contentType: first.headers.get("content-type"),
    loadMs: first.elapsedMs,
  });

  while (queue.length > 0 && pages.length < maxPages) {
    const { url, depth } = queue.shift()!;
    if (!robotsAllows(robotsTxt, new URL(url).pathname)) continue;
    let data = firstPagesCache.get(url);
    if (!data) {
      try {
        const res = await safeFetchHtml(url);
        data = {
          html: res.body,
          statusCode: res.status,
          contentType: res.headers.get("content-type"),
          loadMs: res.elapsedMs,
        };
        if (res.redirects.length > 1) {
          errors.push(`Redirect chain (${res.redirects.length} hops) for ${url}`);
        }
      } catch (err) {
        errors.push(err instanceof UnsafeUrlError ? err.message : `Fetch failed: ${url}`);
        pages.push({
          url, statusCode: 0, contentType: null, title: null, metaDescription: null, h1: null,
          h1Count: 0, h2Count: 0, wordCount: 0, canonical: null, robotsMeta: null, viewport: false,
          imagesMissingAlt: 0, internalLinks: 0, externalLinks: 0, internalHrefs: [], brokenLinks: [], structuredData: false,
          ogTitle: null, hreflang: [], loadMs: 0, crawlDepth: depth, contentHash: null,
        });
        continue;
      }
    }

    const isHtml = (data.contentType ?? "").includes("html");
    if (!isHtml) continue;

    const page = extractPage(url, data.html, data.statusCode, data.contentType, depth, data.loadMs);
    if (checkBrokenLinks) page.brokenLinks = await checkLinks(url, data.html);
    pages.push(page);

    if (depth < maxDepth && data.statusCode < 400) {
      const $ = cheerio.load(data.html);
      $("a[href]").each((_, el) => {
        const href = $(el).attr("href");
        if (!href) return;
        const n = normalizeUrl(url, href);
        if (!n) return;
        const u = new URL(n);
        if (stripWww(u.hostname) !== siteHost) return;
        if (seen.has(n)) return;
        if (pages.length + queue.length >= maxPages * 2) return;
        seen.add(n);
        queue.push({ url: n, depth: depth + 1 });
      });
    }
  }

  return {
    startUrl: started.toString(),
    finalUrl,
    pages,
    robotsTxt,
    robotsStatus,
    sitemapFound,
    sitemapIndex,
    sitemapUrls,
    https: finalUrl.startsWith("https://"),
    redirectChain,
    errors,
  };
}
