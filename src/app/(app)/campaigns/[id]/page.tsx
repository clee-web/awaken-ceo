import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { requireOrg } from "@/lib/auth";
import { db } from "@/lib/db";
import { Badge, Card } from "@/components/ui";
import { money, shortDate, timeAgo } from "@/lib/format";
import { channelMeta } from "@/lib/providers";
import { buildUtmUrl } from "@/lib/campaigns/runner";
import CampaignActions from "@/components/campaigns/actions";
import CampaignStatsChart from "@/components/campaigns/stats-chart";

function parse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default async function CampaignDetail({ params }: PageProps<"/campaigns/[id]">) {
  const ctx = await requireOrg();
  const { id } = await params;
  const campaign = await db.campaign.findFirst({
    where: { id, organizationId: ctx.organization.id },
    include: {
      website: true,
      budget: true,
      settings: true,
      targets: true,
      statistics: { orderBy: { date: "asc" }, take: 60 },
      statusHistory: { orderBy: { createdAt: "desc" } },
    },
  });
  if (!campaign) notFound();

  const meta = channelMeta(campaign.channel);
  const totals = campaign.statistics.reduce(
    (acc, s) => ({
      impressions: acc.impressions + s.impressions,
      clicks: acc.clicks + s.clicks,
      conversions: acc.conversions + s.conversions,
      spend: acc.spend + s.spendCents,
    }),
    { impressions: 0, clicks: 0, conversions: 0, spend: 0 }
  );
  const ctr = totals.impressions > 0 ? (totals.clicks / totals.impressions) * 100 : null;
  const cpc = totals.clicks > 0 ? totals.spend / totals.clicks : null;
  const utm = parse<Record<string, string>>(campaign.utm, {});
  const creative = parse<Record<string, string>>(campaign.settings?.creative ?? "{}", {});
  const schedule = parse<{ days?: number[]; timezone?: string }>(campaign.settings?.schedule ?? "{}", {});
  const audience = parse<Record<string, unknown>>(campaign.settings?.audience ?? "{}", {});
  const target = campaign.targets[0];
  const interests = parse<string[]>(target?.interests ?? "[]", []);
  const finalUrl = campaign.landingPage ? buildUtmUrl(campaign.landingPage, utm) : null;
  const canManage = ["owner", "admin", "member"].includes(ctx.role);
  const dayLabels = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  return (
    <div>
      <Link href="/campaigns" className="mb-4 inline-flex items-center gap-1.5 text-[12px] text-muted hover:text-ink">
        <ArrowLeft className="size-3.5" /> Campaigns
      </Link>

      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight">{campaign.name}</h1>
            <Badge status={campaign.status} />
          </div>
          <p className="mt-1 text-[13px] text-muted">
            {meta?.name ?? campaign.channel} · {campaign.objective.replace(/_/g, " ")} · {campaign.website.name} · created {timeAgo(campaign.createdAt)}
          </p>
        </div>
        <CampaignActions campaignId={campaign.id} status={campaign.status} launched={!!campaign.providerCampaignId} canManage={canManage} />
      </div>

      {campaign.providerError ? (
        <div className="mb-4 rounded-lg border border-rose/40 bg-rose/10 px-4 py-3 text-[12px] text-rose">
          <span className="font-medium">Provider error:</span> {campaign.providerError}
        </div>
      ) : null}

      {campaign.channel === "referral" && campaign.status === "active" ? (
        <div className="mb-4 rounded-lg border border-cyan/40 bg-cyan/10 px-4 py-3 text-[12px] text-cyan">
          Referral link is live. Share it anywhere — visits tagged <span className="font-mono">{utm.utm_campaign ?? `referral-${campaign.id}`}</span> are attributed by your installed tracker. Referral traffic does not automatically improve Google rankings.
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-3 xl:grid-cols-6">
        {[
          { label: "Impressions", value: totals.impressions.toLocaleString() },
          { label: "Clicks", value: totals.clicks.toLocaleString() },
          { label: "Conversions", value: totals.conversions.toLocaleString() },
          { label: "Spend", value: money(totals.spend, campaign.currency) },
          { label: "CTR", value: ctr === null ? "—" : `${ctr.toFixed(2)}%` },
          { label: "CPC", value: cpc === null ? "—" : money(Math.round(cpc), campaign.currency) },
        ].map((s) => (
          <div key={s.label} className="card px-4 py-3">
            <div className="text-[10px] uppercase tracking-wider text-muted">{s.label}</div>
            <div className="mt-1 text-lg font-semibold">{s.value}</div>
          </div>
        ))}
      </div>
      <p className="mt-1.5 text-[10px] text-muted">Totals come from provider-synced statistics (last 60 days). Empty values mean the provider has not reported data yet.</p>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <div className="card-head"><span className="card-title">Daily performance</span><span className="text-[11px] text-muted">clicks & conversions</span></div>
          <div className="p-4">
            {campaign.statistics.length === 0 ? (
              <div className="flex h-48 items-center justify-center text-[12px] text-muted">
                No provider statistics yet. Use “Sync now” after the provider reports data.
              </div>
            ) : (
              <CampaignStatsChart
                data={campaign.statistics.map((s) => ({
                  date: s.date.toISOString().slice(0, 10),
                  impressions: s.impressions,
                  clicks: s.clicks,
                  conversions: s.conversions,
                  spend: s.spendCents / 100,
                }))}
              />
            )}
          </div>
        </Card>

        <Card>
          <div className="card-head"><span className="card-title">Budget</span></div>
          <div className="space-y-3 p-5 text-[12px]">
            <div className="flex justify-between"><span className="text-muted">Daily</span><span>{money(campaign.budget?.dailyCents ?? 0, campaign.currency)}</span></div>
            <div className="flex justify-between"><span className="text-muted">Total</span><span>{money(campaign.budget?.totalCents ?? 0, campaign.currency)}</span></div>
            <div className="flex justify-between"><span className="text-muted">Spent (synced)</span><span>{money(campaign.budget?.spentCents ?? 0, campaign.currency)}</span></div>
            <div className="h-1.5 overflow-hidden rounded-full bg-line">
              <div
                className="h-full rounded-full bg-blue"
                style={{ width: `${campaign.budget && campaign.budget.totalCents > 0 ? Math.min(100, Math.round((totals.spend / campaign.budget.totalCents) * 100)) : 0}%` }}
              />
            </div>
            <div className="flex justify-between border-t border-line pt-3"><span className="text-muted">Remaining</span><span>{money(Math.max(0, (campaign.budget?.totalCents ?? 0) - totals.spend), campaign.currency)}</span></div>
            <div className="flex justify-between"><span className="text-muted">Schedule</span><span className="text-right">{campaign.startDate ? shortDate(campaign.startDate) : "Now"} → {campaign.endDate ? shortDate(campaign.endDate) : "open"}</span></div>
            <div className="flex justify-between"><span className="text-muted">Days</span><span>{schedule.days && schedule.days.length > 0 ? schedule.days.map((d) => dayLabels[d]).join(", ") : "Every day"}</span></div>
            {schedule.timezone ? <div className="flex justify-between"><span className="text-muted">Timezone</span><span>{schedule.timezone}</span></div> : null}
            {campaign.settings?.bidding ? <div className="flex justify-between"><span className="text-muted">Bidding</span><span className="font-mono text-[11px]">{campaign.settings.bidding}</span></div> : null}
          </div>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Card>
          <div className="card-head"><span className="card-title">Delivery</span></div>
          <div className="space-y-3 p-5 text-[12px]">
            <div>
              <div className="text-[10px] uppercase tracking-wider text-muted">Landing page (with UTMs)</div>
              {finalUrl ? (
                <a href={finalUrl} target="_blank" rel="noreferrer" className="mt-0.5 flex items-center gap-1 break-all text-cyan hover:underline">
                  {finalUrl.replace(/^https?:\/\//, "")} <ExternalLink className="size-3 shrink-0" />
                </a>
              ) : (
                <span className="text-muted">not set</span>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2 border-t border-line pt-3">
              {Object.entries(utm).map(([k, v]) => (
                <div key={k}><span className="text-muted">{k}:</span> <span className="font-mono text-[11px]">{v}</span></div>
              ))}
            </div>
            <div className="border-t border-line pt-3">
              <div className="text-[10px] uppercase tracking-wider text-muted">Targeting</div>
              <div className="mt-0.5">
                {target?.country || "All countries"} · {target?.language || "any language"} · {target?.device ?? "all devices"}
              </div>
              {interests.length > 0 ? <div className="mt-1 text-muted">Interests: {interests.join(", ")}</div> : null}
              {Object.keys(audience).length > 0 ? <div className="mt-1 truncate text-[10px] text-muted">Audience config: {JSON.stringify(audience)}</div> : null}
            </div>
          </div>
        </Card>

        <Card>
          <div className="card-head"><span className="card-title">Creative</span></div>
          <div className="p-5 text-[12px]">
            {Object.values(creative).some((v) => v && v.trim() !== "") ? (
              <div className="space-y-3">
                {creative.headlines ? <div><div className="text-[10px] uppercase tracking-wider text-muted">Headlines</div><div className="whitespace-pre-line">{creative.headlines}</div></div> : null}
                {creative.descriptions ? <div><div className="text-[10px] uppercase tracking-wider text-muted">Descriptions</div><div className="whitespace-pre-line">{creative.descriptions}</div></div> : null}
                {creative.primaryText ? <div><div className="text-[10px] uppercase tracking-wider text-muted">Primary text</div><div className="whitespace-pre-line">{creative.primaryText}</div></div> : null}
              </div>
            ) : (
              <p className="text-muted">{campaign.channel === "referral" ? "Not required for referral campaigns." : "No creative entered. Some providers reject campaigns without ad copy."}</p>
            )}
          </div>
        </Card>
      </div>

      <Card className="mt-4">
        <div className="card-head"><span className="card-title">Status history</span>{campaign.providerCampaignId ? <span className="font-mono text-[10px] text-muted">provider id: {campaign.providerCampaignId}</span> : null}</div>
        <div className="p-5">
          <ol className="space-y-3">
            {campaign.statusHistory.map((h) => (
              <li key={h.id} className="flex gap-3">
                <div className="mt-1 size-2 shrink-0 rounded-full bg-purple" />
                <div>
                  <div className="text-[12px]">
                    <span className="text-muted">{h.fromStatus ?? "—"} → </span>
                    <span className="font-medium">{h.toStatus}</span>
                  </div>
                  <div className="text-[11px] text-muted">{h.reason} · {timeAgo(h.createdAt)}</div>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </Card>
    </div>
  );
}
