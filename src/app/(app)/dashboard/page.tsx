import Link from "next/link";
import { ArrowUpRight, CircleDollarSign, Globe2, MousePointerClick, Search, Target, Users } from "lucide-react";
import { requireOrg } from "@/lib/auth";
import { db } from "@/lib/db";
import { getTrafficSummary, getCampaignTotals } from "@/lib/analytics";
import { getPlanForOrg } from "@/lib/limits";
import { money, num, timeAgo, healthLabel, tone } from "@/lib/format";
import { Badge, Card, Empty, PageHeader, Stat } from "@/components/ui";
import { TrafficChart, SourceBars, DeviceDonut } from "@/components/charts";
import DashboardFilters from "@/components/dashboard-filters";

export default async function Dashboard({ searchParams }: PageProps<"/dashboard">) {
  const ctx = await requireOrg();
  const params = await searchParams;
  const range = [7, 30, 90].includes(Number(params.range)) ? Number(params.range) : 30;
  const websites = await db.website.findMany({ where: { organizationId: ctx.organization.id }, orderBy: { createdAt: "asc" } });
  const websiteId = typeof params.website === "string" && websites.some((w) => w.id === params.website) ? params.website : null;

  const [summary, campaigns, wallet, plan, audits, tracked, activity, connectedGsc] = await Promise.all([
    getTrafficSummary(ctx.organization.id, websiteId, range),
    getCampaignTotals(ctx.organization.id, websiteId, range),
    db.wallet.findUnique({ where: { organizationId: ctx.organization.id } }),
    getPlanForOrg(ctx.organization.id),
    db.seoAudit.findMany({
      where: { organizationId: ctx.organization.id, status: "completed", ...(websiteId ? { websiteId } : {}) },
      include: { score: true },
      orderBy: { completedAt: "desc" },
      take: 20,
    }),
    db.trackedKeyword.findMany({
      where: { organizationId: ctx.organization.id, ...(websiteId ? { websiteId } : {}) },
      include: { history: { orderBy: { checkedAt: "desc" }, take: 1 } },
    }),
    db.activityLog.findMany({ where: { organizationId: ctx.organization.id }, orderBy: { createdAt: "desc" }, take: 10 }),
    db.websiteIntegration.count({ where: { kind: "gsc", website: { organizationId: ctx.organization.id } } }),
  ]);

  const latestPerSite = new Map<string, number>();
  for (const a of audits) {
    if (a.score && !latestPerSite.has(a.websiteId)) latestPerSite.set(a.websiteId, a.score.overall);
  }
  const seoHealth = latestPerSite.size ? Math.round([...latestPerSite.values()].reduce((x, y) => x + y, 0) / latestPerSite.size) : null;
  const health = healthLabel(seoHealth);
  const activeCampaigns = campaigns.filter((c) => c.status === "active").length;
  const topPositions = tracked.filter((k) => (k.history[0]?.position ?? 999) <= 3).length;
  const spendCents = campaigns.reduce((a, c) => a + c.spendCents, 0);

  return (
    <div>
      <PageHeader
        title={`Welcome back, ${ctx.user.name.split(" ")[0]}`}
        subtitle="Every number below is measured by the Awaken tracker, the crawler, or synchronized from connected provider APIs."
        actions={<DashboardFilters websites={websites} activeWebsite={websiteId ?? ""} />}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        <Stat label="Unique visitors" value={num(summary.totals.visitors)} hint={`${range}-day window`} accent="text-ink" />
        <Stat label="Sessions" value={num(summary.totals.sessions)} hint={`${num(summary.totals.pageviews)} pageviews`} />
        <Stat label="Conversions" value={num(summary.totals.conversions)} hint={summary.totals.conversionValueCents ? `Value ${money(summary.totals.conversionValueCents)}` : "Goals measured by tracker"} />
        <Stat label="Active campaigns" value={num(activeCampaigns)} hint={`${campaigns.length} total campaigns`} />
        <Stat label="SEO health" value={seoHealth === null ? "—" : `${seoHealth}`} accent={health.tone} hint={seoHealth === null ? "Run your first audit" : health.label} />
        <Stat label="Tracked keywords" value={num(tracked.length)} hint={topPositions ? `${topPositions} in top 3` : "Add keywords to track"} />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <div className="card-head">
            <span className="card-title">Traffic — last {range} days</span>
            <div className="flex items-center gap-3 text-[11px] text-muted">
              <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-purple" />Sessions</span>
              <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-cyan" />Visitors</span>
            </div>
          </div>
          <div className="p-4">
            <TrafficChart data={summary.series} />
          </div>
        </Card>

        <Card>
          <div className="card-head">
            <span className="card-title">Wallet</span>
            <Link href="/billing" className="text-[12px] text-cyan hover:underline">Manage</Link>
          </div>
          <div className="space-y-4 p-5">
            <div>
              <div className="text-[11px] uppercase tracking-wider text-muted">Balance</div>
              <div className="mt-1 flex items-center gap-2 text-2xl font-semibold">
                <CircleDollarSign className="size-5 text-green" />
                {money(wallet?.balanceCents ?? 0, wallet?.currency ?? "USD")}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 text-[12px]">
              <div className="rounded-lg border border-line bg-surface-2 px-3 py-2">
                <div className="text-muted">Plan</div>
                <div className="mt-0.5 font-medium">{plan.name}</div>
              </div>
              <div className="rounded-lg border border-line bg-surface-2 px-3 py-2">
                <div className="text-muted">Ad spend ({range}d)</div>
                <div className="mt-0.5 font-medium">{money(spendCents)}</div>
              </div>
            </div>
            <p className="text-[11px] leading-relaxed text-muted">
              Subscription billing and external ad budgets are kept separate. Paid channels bill your own provider account directly.
            </p>
          </div>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-3">
        <Card>
          <div className="card-head"><span className="card-title">Traffic sources</span></div>
          <div className="p-5"><SourceBars data={summary.sources.map((s) => ({ name: s.name, value: s.sessions }))} /></div>
        </Card>
        <Card>
          <div className="card-head"><span className="card-title">Devices</span></div>
          <div className="p-5">
            <DeviceDonut data={summary.devices.map((d) => ({ name: d.name, value: d.sessions }))} />
            <div className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1 text-[11px] text-muted">
              {summary.devices.slice(0, 4).map((d) => (
                <span key={d.name}>{d.name}: {d.sessions}</span>
              ))}
            </div>
          </div>
        </Card>
        <Card>
          <div className="card-head">
            <span className="card-title">Geographic distribution</span>
            <Globe2 className="size-4 text-muted" />
          </div>
          <div className="p-5">
            {summary.countries.length === 0 ? (
              <div className="py-6 text-center text-[12px] text-muted">Country data appears once visitors arrive (from edge headers, when available).</div>
            ) : (
              <div className="space-y-2">
                {summary.countries.slice(0, 6).map((c) => (
                  <div key={c.name} className="flex items-center justify-between rounded-lg border border-line/60 bg-surface-2 px-3 py-2 text-[12px]">
                    <span>{c.name}</span>
                    <span className="text-muted">{c.sessions} sessions</span>
                  </div>
                ))}
              </div>
            )}
            <div className="mt-3 text-[11px] text-muted">
              Google Search Console: {connectedGsc > 0 ? <span className="text-green">connected</span> : <Link href="/integrations" className="text-cyan hover:underline">not connected — connect to import clicks</Link>}
            </div>
          </div>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <div className="card-head">
            <span className="card-title">Campaigns</span>
            <Link href="/campaigns" className="text-[12px] text-cyan hover:underline">View all</Link>
          </div>
          {campaigns.length === 0 ? (
            <div className="p-5">
              <Empty
                title="No campaigns yet"
                body="Create a campaign and launch it on a connected channel. Only providers with verified authorization appear as available."
                action={<Link href="/campaigns" className="btn btn-primary">Create campaign</Link>}
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr><th>Campaign</th><th>Channel</th><th>Status</th><th className="text-right">Impr.</th><th className="text-right">Clicks</th><th className="text-right">Conv.</th><th className="text-right">Spend</th></tr>
                </thead>
                <tbody>
                  {campaigns.slice(0, 6).map((c) => (
                    <tr key={c.id}>
                      <td>
                        <Link href={`/campaigns/${c.id}`} className="font-medium hover:text-cyan">{c.name}</Link>
                        <div className="text-[11px] text-muted">{c.website}</div>
                      </td>
                      <td className="text-muted">{c.channel.replace(/_/g, " ")}</td>
                      <td><Badge status={c.status} /></td>
                      <td className="text-right">{num(c.impressions)}</td>
                      <td className="text-right">{num(c.clicks)}</td>
                      <td className="text-right">{num(c.conversions)}</td>
                      <td className="text-right">{money(c.spendCents, c.currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card>
          <div className="card-head"><span className="card-title">Activity</span></div>
          <div className="p-2">
            {activity.length === 0 ? (
              <div className="px-3 py-6 text-center text-[12px] text-muted">Actions across this workspace will appear here.</div>
            ) : (
              activity.map((a) => (
                <div key={a.id} className="rounded-lg px-3 py-2.5 hover:bg-white/[0.02]">
                  <div className="text-[12px] font-medium text-ink">{a.action.replace(/\./g, " · ")}</div>
                  <div className="mt-0.5 line-clamp-2 text-[11px] text-muted">{a.detail}</div>
                  <div className="mt-1 text-[10px] text-muted/70">{timeAgo(a.createdAt)}</div>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <QuickLink href="/websites" icon={Globe2} title="Add a website" body="Verify ownership and install the tracker." />
        <QuickLink href="/seo" icon={Search} title="Run an SEO audit" body="Crawl pages and get real, documented findings." />
        <QuickLink href="/keywords" icon={Target} title="Research keywords" body="Provider-backed volumes and rank tracking." />
        <QuickLink href="/ai" icon={MousePointerClick} title="Ask the AI" body="Grounded in your audits and campaign data." />
      </div>
    </div>
  );
}

function QuickLink({ href, icon: Icon, title, body }: { href: string; icon: React.ComponentType<{ className?: string }>; title: string; body: string }) {
  return (
    <Link href={href} className="card group flex items-start justify-between gap-3 p-4 transition-colors hover:border-purple/40">
      <div className="flex items-start gap-3">
        <Icon className="mt-0.5 size-4 text-purple" />
        <div>
          <div className="text-[13px] font-medium">{title}</div>
          <div className="mt-0.5 text-[11px] leading-relaxed text-muted">{body}</div>
        </div>
      </div>
      <ArrowUpRight className="size-4 text-muted opacity-0 transition-opacity group-hover:opacity-100" />
    </Link>
  );
}
