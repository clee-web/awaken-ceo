import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink, Search } from "lucide-react";
import { requireOrg } from "@/lib/auth";
import { db } from "@/lib/db";
import { appUrl as appUrlFromEnv } from "@/lib/app-url";
import { timeAgo, shortDate } from "@/lib/format";
import { Badge, Card, Empty, Mono, PageHeader } from "@/components/ui";
import { CopyButton, VerifyWebsite } from "@/components/websites/verify";
import { GoalManager } from "@/components/websites/goals";
import WordPressPanel from "@/components/websites/wordpress-panel";
import DeleteWebsite from "@/components/websites/delete-website";
import { getGscMetrics, gscConfigured } from "@/lib/integrations/gsc";
import { pagespeedConfigured } from "@/lib/integrations/pagespeed";

export default async function WebsiteDetail({ params, searchParams }: PageProps<"/websites/[id]">) {
  const ctx = await requireOrg();
  const { id } = await params;
  const sp = await searchParams;
  const website = await db.website.findFirst({
    where: { id, organizationId: ctx.organization.id },
    include: {
      verifications: { orderBy: { createdAt: "desc" } },
      trackingSite: { include: { _count: { select: { events: true, sessions: true } }, events: { orderBy: { createdAt: "desc" }, take: 1 } } },
      integrations: true,
      conversionGoals: { include: { _count: { select: { conversions: true } } }, orderBy: { createdAt: "asc" } },
      audits: { orderBy: { createdAt: "desc" }, include: { score: true }, take: 5 },
    },
  });
  if (!website) notFound();

  const verification = website.verifications[0];
  const appUrl = appUrlFromEnv();
  const trackerSnippet = `<script\n  src="${appUrl}/t.js"\n  data-site-id="${website.trackingSite?.siteKey ?? ""}"\n  async\n></script>`;
  const conversionSnippet = `// after a signup / purchase on your site\nawaken.conversion("${website.conversionGoals[0]?.apiKey ?? "YOUR_GOAL_KEY"}", { valueCents: 4900, currency: "USD" });`;
  const gsc = website.integrations.find((i) => i.kind === "gsc" && i.status === "connected");
  const gscMetrics = gsc ? await getGscMetrics(website.id) : null;
  const wp = website.integrations.find((i) => i.kind === "wordpress" && i.status === "connected");
  const lastEvent = website.trackingSite?.events[0]?.createdAt ?? null;

  const gscBanner =
    sp.gsc === "connected"
      ? { tone: "border-green/40 bg-green/10 text-green", text: "Search Console connected. Clicks and impressions are now read from the API." }
      : sp.gsc === "no_property"
        ? { tone: "border-amber/40 bg-amber/10 text-amber", text: "Google connected, but no Search Console property matches this domain. Add the property in Search Console and retry." }
        : sp.gsc === "error"
          ? { tone: "border-rose/40 bg-rose/10 text-rose", text: "Search Console connection failed. Check the OAuth configuration and try again." }
          : null;

  return (
    <div>
      <Link href="/websites" className="mb-4 inline-flex items-center gap-1.5 text-[12px] text-muted hover:text-ink">
        <ArrowLeft className="size-3.5" /> All websites
      </Link>
      <PageHeader
        title={website.name}
        subtitle={website.url}
        actions={
          <div className="flex items-center gap-2">
            <a href={website.url} target="_blank" rel="noreferrer" className="btn btn-ghost"><ExternalLink className="size-4" /> Visit</a>
            <Link href={`/seo?website=${website.id}`} className="btn btn-blue"><Search className="size-4" /> SEO audits</Link>
            <DeleteWebsite websiteId={website.id} name={website.name} />
          </div>
        }
      />

      {gscBanner ? <div className={`mb-4 rounded-lg border px-4 py-2.5 text-[12px] ${gscBanner.tone}`}>{gscBanner.text}</div> : null}

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <div className="card-head">
            <span className="card-title">Ownership verification</span>
            <Badge status={website.status} />
          </div>
          <div className="space-y-4 p-5">
            {website.status !== "verified" && verification ? (
              <>
                <p className="text-[12px] leading-relaxed text-muted">
                  Add this meta tag inside the <Mono>&lt;head&gt;</Mono> of your homepage, or upload the verification file, then run the check.
                </p>
                <div className="flex items-start justify-between gap-3 rounded-lg border border-line bg-surface-2 p-3">
                  <code className="break-all font-mono text-[11px] text-cyan">
                    {`<meta name="awaken-site-verification" content="${verification.token}">`}
                  </code>
                  <CopyButton value={`<meta name="awaken-site-verification" content="${verification.token}">`} />
                </div>
                <div className="flex items-start justify-between gap-3 rounded-lg border border-line bg-surface-2 p-3">
                  <code className="break-all font-mono text-[11px] text-muted">
                    {`/.well-known/awaken-verification-${verification.token}.txt`} → contains <span className="text-cyan">{verification.token}</span>
                  </code>
                  <CopyButton value={verification.token} label="Copy token" />
                </div>
                <VerifyWebsite websiteId={website.id} />
              </>
            ) : (
              <p className="text-[13px] text-green">Ownership verified {website.verifiedAt ? shortDate(website.verifiedAt) : ""}. Audits are enabled for this website.</p>
            )}
          </div>
        </Card>

        <Card>
          <div className="card-head"><span className="card-title">Tracker status</span></div>
          <div className="space-y-3 p-5 text-[12px]">
            <div className="flex items-center justify-between">
              <span className="text-muted">Sessions recorded</span>
              <span className="font-medium">{website.trackingSite?._count.sessions ?? 0}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted">Events recorded</span>
              <span className="font-medium">{website.trackingSite?._count.events ?? 0}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted">Last event</span>
              <span className="font-medium">{lastEvent ? timeAgo(lastEvent) : "none yet"}</span>
            </div>
            <p className="text-[11px] leading-relaxed text-muted">
              The tracker sends pageviews, UTM attribution, outbound clicks, optional form events and conversions to Awaken. It never uses fingerprinting.
            </p>
          </div>
        </Card>
      </div>

      <Card className="mt-4">
        <div className="card-head">
          <span className="card-title">Install the Awaken tracker</span>
          <CopyButton value={trackerSnippet} label="Copy snippet" />
        </div>
        <div className="grid gap-4 p-5 lg:grid-cols-2">
          <div>
            <pre className="overflow-x-auto rounded-lg border border-line bg-surface-2 p-4 font-mono text-[11px] leading-relaxed text-cyan">{trackerSnippet}</pre>
            <p className="mt-2 text-[11px] leading-relaxed text-muted">
              Paste before <Mono>&lt;/head&gt;</Mono> on every page. Add <Mono>data-forms=&quot;true&quot;</Mono> to capture form submissions, and{" "}
              <Mono>data-consent-mode=&quot;strict&quot;</Mono> to gate tracking behind <Mono>window.awakenConsent()</Mono>.
            </p>
          </div>
          <div>
            <div className="text-[12px] font-medium">Conversion calls</div>
            <pre className="mt-2 overflow-x-auto rounded-lg border border-line bg-surface-2 p-4 font-mono text-[11px] leading-relaxed text-amber">{conversionSnippet}</pre>
            <p className="mt-2 text-[11px] leading-relaxed text-muted">
              Server-side conversions: POST to <Mono>/api/track/conversion</Mono> with the goal key and a unique <Mono>eventId</Mono> — duplicates are ignored.
            </p>
          </div>
        </div>
      </Card>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Card>
          <div className="card-head"><span className="card-title">Conversion goals</span></div>
          <div className="p-5">
            <GoalManager
              websiteId={website.id}
              goals={website.conversionGoals.map((g) => ({
                id: g.id,
                name: g.name,
                kind: g.kind,
                eventName: g.eventName,
                valueCents: g.valueCents,
                currency: g.currency,
                apiKey: g.apiKey,
                active: g.active,
                count: g._count.conversions,
              }))}
            />
          </div>
        </Card>

        <Card>
          <div className="card-head"><span className="card-title">Integrations</span></div>
          <div className="space-y-4 p-5">
            <div className="rounded-lg border border-line bg-surface-2 p-3.5">
              <div className="flex items-center justify-between">
                <div className="text-[13px] font-medium">Google Search Console</div>
                <Badge status={gsc ? "connected" : "disconnected"} />
              </div>
              {gscMetrics ? (
                <div className="mt-2 grid grid-cols-3 gap-2 text-center text-[11px]">
                  <div><div className="text-[14px] font-semibold">{gscMetrics.clicks.toLocaleString()}</div><div className="text-muted">clicks (28d)</div></div>
                  <div><div className="text-[14px] font-semibold">{gscMetrics.impressions.toLocaleString()}</div><div className="text-muted">impressions</div></div>
                  <div><div className="text-[14px] font-semibold">{gscMetrics.position.toFixed(1)}</div><div className="text-muted">avg position</div></div>
                </div>
              ) : (
                <div className="mt-2 flex items-center justify-between gap-2">
                  <p className="text-[11px] text-muted">
                    {gscConfigured() ? "Connect to import real clicks and impressions." : "Requires GOOGLE_OAUTH_CLIENT_ID and GOOGLE_OAUTH_CLIENT_SECRET on the server."}
                  </p>
                  {gscConfigured() ? (
                    <a className="btn btn-blue h-7 px-2 text-[11px]" href={`/api/integrations/google/start?websiteId=${website.id}`}>Connect</a>
                  ) : null}
                </div>
              )}
            </div>

            <div className="rounded-lg border border-line bg-surface-2 p-3.5">
              <div className="flex items-center justify-between">
                <div className="text-[13px] font-medium">WordPress</div>
                <Badge status={wp ? "connected" : "disconnected"} />
              </div>
              <div className="mt-2">
                <WordPressPanel websiteId={website.id} connected={!!wp} />
              </div>
            </div>

            <div className="rounded-lg border border-line bg-surface-2 p-3.5 text-[12px]">
              <div className="flex items-center justify-between">
                <span className="font-medium">PageSpeed Insights</span>
                <Badge status={pagespeedConfigured() ? "connected" : "disconnected"} label={pagespeedConfigured() ? "configured" : "not configured"} />
              </div>
              <p className="mt-1 text-[11px] text-muted">
                {pagespeedConfigured()
                  ? "Core Web Vitals are measured on every audit."
                  : "Set PAGESPEED_API_KEY to add Core Web Vitals and Lighthouse scores to audits."}
              </p>
            </div>
          </div>
        </Card>
      </div>

      <Card className="mt-4">
        <div className="card-head">
          <span className="card-title">Recent audits</span>
          <Link href={`/seo?website=${website.id}`} className="text-[12px] text-cyan hover:underline">Run a new audit</Link>
        </div>
        {website.audits.length === 0 ? (
          <div className="p-5">
            <Empty title="No audits yet" body="Run the first crawl to get real technical, on-page and content findings." action={<Link href={`/seo?website=${website.id}`} className="btn btn-primary">Open SEO audits</Link>} />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead><tr><th>Started</th><th>Status</th><th>Pages</th><th>Score</th><th>Completed</th></tr></thead>
              <tbody>
                {website.audits.map((a) => (
                  <tr key={a.id}>
                    <td><Link className="hover:text-cyan" href={`/seo/${a.id}`}>{shortDate(a.createdAt)}</Link></td>
                    <td><Badge status={a.status} /></td>
                    <td>{a.pagesCrawled}</td>
                    <td>{a.score?.overall ?? "—"}</td>
                    <td className="text-muted">{a.completedAt ? timeAgo(a.completedAt) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
