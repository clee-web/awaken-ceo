import type { CrawlResult, CrawledPage } from "../seo/crawler";

/**
 * Organic-growth planning: everything here is derived from the site's own
 * crawl result plus the user's own target queries. No third-party API and no
 * invented metrics — volume, rankings and difficulty are never estimated.
 */

export type OrganicPage = {
  url: string;
  title: string | null;
  h1: string | null;
  metaDescription: string | null;
  wordCount: number;
  h2Count: number;
  inbound: number;
  outbound: number;
  statusCode: number;
  noindex: boolean;
  jsShell: boolean;
};

export type DiscoverySummary = {
  finalUrl: string;
  https: boolean;
  robotsStatus: number;
  sitemapFound: boolean;
  sitemapIndex: boolean;
  sitemapUrlCount: number;
  redirectHops: number;
  errors: string[];
  pagesCrawled: number;
  jsShell: boolean;
};

export type QuickWin = {
  url: string;
  issues: { code: string; label: string; fix: string }[];
};

export type InternalLinkIdea = {
  target: string;
  anchor: string;
  inbound: number;
  sources: string[];
};

export type ContentBrief = {
  query: string;
  covered: boolean;
  matchedUrl: string | null;
  title: string;
  metaDescription: string;
  h1: string;
  slug: string;
  outline: string[];
  faqs: string[];
  targetWords: number;
  internalLinkFrom: { url: string; anchor: string }[];
};

export type SocialDraft = { network: string; text: string; url: string };
export type ReferralLink = { partner: string; url: string };
export type DiscoveryAction = { done: boolean; label: string; detail: string };

function normalizeKey(u: string): string {
  try {
    const url = new URL(u);
    const path = url.pathname.replace(/\/+$/, "") || "/";
    return `${url.hostname.replace(/^www\./, "")}${path}`.toLowerCase();
  } catch {
    return u.toLowerCase();
  }
}

export function toOrganicPages(pages: CrawledPage[]): OrganicPage[] {
  const related = new Map<string, CrawledPage[]>();
  for (const p of pages) {
    for (const href of p.internalHrefs) {
      const key = normalizeKey(href);
      const list = related.get(key) ?? [];
      list.push(p);
      related.set(key, list);
    }
  }
  return pages.map((p) => {
    const linking = (related.get(normalizeKey(p.url)) ?? []).filter((src) => src.url !== p.url);
    return {
      url: p.url,
      title: p.title,
      h1: p.h1,
      metaDescription: p.metaDescription,
      wordCount: p.wordCount,
      h2Count: p.h2Count,
      inbound: linking.length,
      outbound: p.internalLinks,
      statusCode: p.statusCode,
      noindex: (p.robotsMeta ?? "").toLowerCase().includes("noindex"),
      jsShell: p.wordCount < 40 && p.h1Count === 0 && p.statusCode < 400,
    };
  });
}

export function buildDiscovery(crawl: CrawlResult): DiscoverySummary {
  const okPages = crawl.pages.filter((p) => p.statusCode > 0 && p.statusCode < 400);
  const shells = okPages.filter((p) => p.wordCount < 40 && p.h1Count === 0).length;
  return {
    finalUrl: crawl.finalUrl,
    https: crawl.https,
    robotsStatus: crawl.robotsStatus,
    sitemapFound: crawl.sitemapFound,
    sitemapIndex: crawl.sitemapIndex,
    sitemapUrlCount: crawl.sitemapUrls.length,
    redirectHops: crawl.redirectChain.length,
    errors: crawl.errors.slice(0, 20),
    pagesCrawled: crawl.pages.length,
    jsShell: okPages.length > 0 && shells / okPages.length >= 0.5,
  };
}

export function discoveryActions(d: DiscoverySummary): DiscoveryAction[] {
  return [
    { done: d.https, label: "HTTPS everywhere", detail: d.https ? "The site is served over HTTPS." : "Serve the site over HTTPS — browsers and crawlers treat plain HTTP as untrusted." },
    { done: d.robotsStatus !== 0, label: "robots.txt reachable", detail: d.robotsStatus !== 0 ? "robots.txt is served." : "Publish /robots.txt that allows your pages and references the sitemap." },
    { done: d.sitemapFound, label: "XML sitemap present", detail: d.sitemapFound ? `Sitemap found${d.sitemapUrlCount ? ` with ${d.sitemapUrlCount} URL(s)` : ""}.` : "Generate one below from this crawl and host it at /sitemap.xml." },
    { done: d.redirectHops <= 1, label: "Direct entry URL", detail: d.redirectHops <= 1 ? "The homepage answers without a redirect chain." : `The start URL redirects through ${d.redirectHops} hops; link the final URL.` },
    { done: !d.jsShell, label: "Server-visible content", detail: d.jsShell ? "Most pages return an almost empty HTML shell — content is rendered only in the browser, so crawlers and social previews see nothing. Pre-render or server-render key pages." : "Pages expose text content in the raw HTML." },
  ];
}

function pathOf(u: string): string {
  try {
    return new URL(u).pathname || "/";
  } catch {
    return u;
  }
}

function slugify(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)+/g, "").slice(0, 60);
}

function truncateWords(s: string, max: number): string {
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  const idx = cut.lastIndexOf(" ");
  return (idx > max * 0.6 ? cut.slice(0, idx) : cut).replace(/[,;:\s]+$/, "");
}

export function quickWins(pages: OrganicPage[]): QuickWin[] {
  const wins: QuickWin[] = [];
  for (const p of pages) {
    if (p.statusCode === 0 || p.statusCode >= 400) continue;
    const issues: QuickWin["issues"] = [];
    const topic = p.h1 || p.title || pathOf(p.url).replace(/[-/]+/g, " ").trim();
    if (!p.title) issues.push({ code: "title", label: "Missing <title>", fix: `Add a title (≤60 chars) such as “${truncateWords(topic || "Page topic — brand", 60)}”.` });
    if (!p.metaDescription) issues.push({ code: "meta", label: "Missing meta description", fix: `Write a 150–160 character description of this page; it becomes the search snippet.` });
    if (!p.h1) issues.push({ code: "h1", label: "Missing H1", fix: `Add one clear H1 heading such as “${topic || "Page topic"}”.` });
    if (p.wordCount < 300) issues.push({ code: "thin", label: `Thin content (${p.wordCount} words)`, fix: "Expand with concrete, verifiable information (services, people, locations, answers to real questions)." });
    if (p.noindex) issues.push({ code: "noindex", label: "Page marked noindex", fix: "Remove the noindex robots directive if this page should appear in search." });
    if (issues.length) wins.push({ url: p.url, issues });
    if (wins.length >= 12) break;
  }
  return wins;
}

export type OrganicAnalysis = {
  discovery: DiscoverySummary;
  pages: OrganicPage[];
  quickWins: QuickWin[];
  orphans: string[];
  internalLinks: InternalLinkIdea[];
  sitemapUrls: string[];
};

export function orphanCandidates(sitemapUrls: string[], crawlPages: CrawledPage[], rootUrl: string): string[] {
  if (sitemapUrls.length === 0) return [];
  const referenced = new Set<string>();
  for (const p of crawlPages) for (const href of p.internalHrefs) referenced.add(normalizeKey(href));
  const known = new Set(crawlPages.map((p) => normalizeKey(p.url)));
  const root = normalizeKey(rootUrl);
  return sitemapUrls
    .filter((u) => {
      const key = normalizeKey(u);
      return key !== root && !known.has(key) && !referenced.has(key);
    })
    .slice(0, 50);
}

const HOME_PATHS = new Set(["/", ""]);

export function internalLinkIdeas(crawlPages: CrawledPage[], pages: OrganicPage[], limit = 8): InternalLinkIdea[] {
  const edges = new Map<string, Set<string>>();
  for (const src of crawlPages) {
    for (const href of src.internalHrefs) {
      const key = normalizeKey(src.url);
      const set = edges.get(key) ?? new Set<string>();
      set.add(normalizeKey(href));
      edges.set(key, set);
    }
  }
  const hubs = [...pages].sort((a, b) => b.inbound - a.inbound || b.wordCount - a.wordCount);
  const ideas: InternalLinkIdea[] = [];
  for (const target of pages) {
    if (target.statusCode === 0 || target.statusCode >= 400) continue;
    if (HOME_PATHS.has(pathOf(target.url))) continue;
    if (target.inbound >= 2) continue;
    const targetKey = normalizeKey(target.url);
    const sources: string[] = [];
    for (const hub of hubs) {
      if (sources.length >= 3) break;
      if (hub.url === target.url) continue;
      if (hub.wordCount < 200) continue;
      if (edges.get(normalizeKey(hub.url))?.has(targetKey)) continue;
      sources.push(hub.url);
    }
    if (sources.length === 0) continue;
    ideas.push({ target: target.url, anchor: target.h1 || target.title || pathOf(target.url), inbound: target.inbound, sources });
    if (ideas.length >= limit) break;
  }
  return ideas;
}

function xmlEscape(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

export function sitemapXml(urls: string[], lastmod: string): string {
  const unique = [...new Set(urls)].sort();
  const entries = unique
    .map((u) => `  <url>\n    <loc>${xmlEscape(u)}</loc>\n    <lastmod>${lastmod}</lastmod>\n  </url>`)
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>\n`;
}

export function sitemapUrlsFor(pages: OrganicPage[], sitemapUrls: string[], rootUrl: string): string[] {
  const good = pages.filter((p) => p.statusCode > 0 && p.statusCode < 400 && !p.noindex && p.url.startsWith("https://")).map((p) => p.url);
  return [...new Set([rootUrl.startsWith("https://") ? rootUrl : "", ...good, ...sitemapUrls.filter((u) => u.startsWith("https://"))])].filter(Boolean);
}

const INTENT_OUTLINES: { match: RegExp; outline: string[] }[] = [
  { match: /cost|price|fee|fund|budget|donat/i, outline: ["What the numbers cover", "Typical cost drivers", "How the budget is used", "Ways to give or fund", "Frequently asked questions"] },
  { match: /how|apply|join|volunteer|partner|register/i, outline: ["What it involves", "Eligibility and requirements", "Step-by-step process", "What to prepare", "Frequently asked questions"] },
  { match: /what|who|about|is\b|why/i, outline: ["Overview", "Why it matters", "Who it is for", "What to expect", "Frequently asked questions"] },
  { match: /where|location|contact|near/i, outline: ["Where we operate", "Contact details", "Opening times or availability", "Directions", "Frequently asked questions"] },
];

function outlineFor(query: string): string[] {
  for (const i of INTENT_OUTLINES) if (i.match.test(query)) return i.outline;
  return ["Overview", "Key facts", "What to expect", "Next steps", "Frequently asked questions"];
}

export function contentBriefs(queries: string[], pages: OrganicPage[]): ContentBrief[] {
  const hubs = [...pages]
    .filter((p) => p.statusCode > 0 && p.statusCode < 400 && p.wordCount >= 200)
    .sort((a, b) => b.inbound - a.inbound || b.wordCount - a.wordCount)
    .slice(0, 3);
  return queries
    .map((q) => q.trim())
    .filter(Boolean)
    .slice(0, 12)
    .map((query) => {
      const tokens = query.toLowerCase().split(/\s+/).filter((t) => t.length >= 3);
      const matched = pages.find((p) => {
        const hay = `${p.url} ${p.title ?? ""} ${p.h1 ?? ""}`.toLowerCase();
        return tokens.length > 0 && tokens.every((t) => hay.includes(t));
      });
      const title = truncateWords(query.charAt(0).toUpperCase() + query.slice(1), 60);
      const meta = `Everything you need to know about ${query.toLowerCase()} — what it means, who it is for, and how to take the next step.`;
      return {
        query,
        covered: Boolean(matched && matched.wordCount >= 300 && !matched.jsShell),
        matchedUrl: matched?.url ?? null,
        title,
        metaDescription: truncateWords(meta, 158),
        h1: title,
        slug: slugify(query) || "page",
        outline: outlineFor(query),
        faqs: [`What is ${query}?`, `How do I get started with ${query}?`, `Who can I contact about ${query}?`],
        targetWords: 900,
        internalLinkFrom: hubs.map((h) => ({ url: h.url, anchor: h.h1 || h.title || query })),
      };
    });
}

function withUtm(base: string, utm: Record<string, string>): string {
  try {
    const url = new URL(base);
    for (const [k, v] of Object.entries(utm)) if (v) url.searchParams.set(k, v);
    return url.toString();
  } catch {
    return base;
  }
}

export function socialDrafts(page: OrganicPage, siteName: string, campaignTag: string): SocialDraft[] {
  const topic = page.h1 || page.title || pathOf(page.url);
  const pageSlug = slugify(pathOf(page.url).replace(/\/+$/, "")) || "home";
  const utm = (source: string) => ({ utm_source: source, utm_medium: "social", utm_campaign: campaignTag, utm_content: pageSlug });
  const hashtags = [...new Set(topic.toLowerCase().split(/[^a-z0-9]+/).filter((t) => t.length > 3))].slice(0, 3).map((t) => `#${t}`);
  return [
    {
      network: "Facebook",
      text: `${topic}\n\n${siteName} — read the full update on our website.`,
      url: withUtm(page.url, utm("facebook")),
    },
    {
      network: "Instagram",
      text: `${topic} ✳\nLink in bio to read more from ${siteName}.\n${hashtags.join(" ")}`.trim(),
      url: withUtm(page.url, utm("instagram")),
    },
    {
      network: "LinkedIn",
      text: `New from ${siteName}: ${topic}. Details and how to get involved:`,
      url: withUtm(page.url, utm("linkedin")),
    },
    {
      network: "WhatsApp / SMS",
      text: `${topic} — ${siteName}. More here:`,
      url: withUtm(page.url, utm("whatsapp")),
    },
    {
      network: "X (Twitter)",
      text: `${topic} — via ${siteName}`,
      url: withUtm(page.url, utm("x")),
    },
  ];
}

export function referralLinks(baseUrl: string, campaignTag: string, partners: string[]): ReferralLink[] {
  return partners
    .map((p) => p.trim())
    .filter(Boolean)
    .slice(0, 20)
    .map((partner) => ({
      partner,
      url: withUtm(baseUrl, { utm_source: slugify(partner) || "partner", utm_medium: "referral", utm_campaign: campaignTag, utm_content: partner }),
    }));
}

export function buildAnalysis(crawl: CrawlResult): OrganicAnalysis {
  const pages = toOrganicPages(crawl.pages);
  const discovery = buildDiscovery(crawl);
  return {
    discovery,
    pages,
    quickWins: quickWins(pages),
    orphans: discovery.sitemapIndex ? [] : orphanCandidates(crawl.sitemapUrls, crawl.pages, crawl.finalUrl),
    internalLinks: internalLinkIdeas(crawl.pages, pages),
    sitemapUrls: sitemapUrlsFor(pages, crawl.sitemapUrls, crawl.finalUrl),
  };
}
