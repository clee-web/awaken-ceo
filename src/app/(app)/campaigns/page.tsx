import Link from "next/link";
import { Plus } from "lucide-react";
import { requireOrg } from "@/lib/auth";
import { db } from "@/lib/db";
import { Badge, Card, Empty, PageHeader } from "@/components/ui";
import { money } from "@/lib/format";
import { channelMeta } from "@/lib/providers";

export default async function CampaignsPage() {
  const ctx = await requireOrg();
  const campaigns = await db.campaign.findMany({
    where: { organizationId: ctx.organization.id },
    include: { website: { select: { name: true } }, budget: true, statistics: true },
    orderBy: { createdAt: "desc" },
  });

  const rows = campaigns.map((c) => {
    const totals = c.statistics.reduce(
      (acc, s) => ({
        impressions: acc.impressions + s.impressions,
        clicks: acc.clicks + s.clicks,
        conversions: acc.conversions + s.conversions,
        spend: acc.spend + s.spendCents,
      }),
      { impressions: 0, clicks: 0, conversions: 0, spend: 0 }
    );
    return { ...c, totals };
  });

  const totalSpend = rows.reduce((a, r) => a + r.totals.spend, 0);
  const activeCount = rows.filter((r) => r.status === "active").length;

  return (
    <div>
      <PageHeader
        title="Campaigns"
        subtitle="Create, launch and monitor real campaigns on connected ad providers. Nothing is marked active until the provider confirms it."
        actions={<Link href="/campaigns/new" className="btn btn-primary"><Plus className="size-4" /> New campaign</Link>}
      />

      <div className="mb-4 grid gap-4 sm:grid-cols-3">
        <div className="card px-5 py-4"><div className="text-[11px] uppercase tracking-wider text-muted">Campaigns</div><div className="mt-1 text-2xl font-semibold">{rows.length}</div></div>
        <div className="card px-5 py-4"><div className="text-[11px] uppercase tracking-wider text-muted">Active</div><div className="mt-1 text-2xl font-semibold text-green">{activeCount}</div></div>
        <div className="card px-5 py-4"><div className="text-[11px] uppercase tracking-wider text-muted">Synced spend (30d)</div><div className="mt-1 text-2xl font-semibold">{money(totalSpend)}</div></div>
      </div>

      {rows.length === 0 ? (
        <Empty
          title="No campaigns yet"
          body="Build a campaign with the wizard, connect a provider in Integrations, and launch once the provider confirms. Referral campaigns work out of the box with the Awaken tracker."
          action={<Link href="/campaigns/new" className="btn btn-primary">Create your first campaign</Link>}
        />
      ) : (
        <Card>
          <div className="card-head"><span className="card-title">All campaigns</span></div>
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr><th>Campaign</th><th>Channel</th><th>Status</th><th>Budget</th><th>Spend</th><th>Clicks</th><th>Conversions</th></tr>
              </thead>
              <tbody>
                {rows.map((c) => {
                  const meta = channelMeta(c.channel);
                  const budgetPct = c.budget && c.budget.totalCents > 0 ? Math.min(100, Math.round((c.totals.spend / c.budget.totalCents) * 100)) : 0;
                  return (
                    <tr key={c.id}>
                      <td>
                        <Link href={`/campaigns/${c.id}`} className="font-medium hover:text-cyan">{c.name}</Link>
                        <div className="text-[11px] text-muted">{c.website.name} · {c.objective.replace(/_/g, " ")}</div>
                      </td>
                      <td className="text-muted">{meta?.name ?? c.channel}</td>
                      <td><Badge status={c.status} /></td>
                      <td>
                        <div className="text-[11px] text-muted">{money(c.budget?.spentCents ?? 0, c.currency)} of {money(c.budget?.totalCents ?? 0, c.currency)}</div>
                        <div className="mt-1 h-1 w-24 overflow-hidden rounded-full bg-line">
                          <div className="h-full rounded-full bg-blue" style={{ width: `${budgetPct}%` }} />
                        </div>
                      </td>
                      <td>{money(c.totals.spend, c.currency)}</td>
                      <td>{c.totals.clicks.toLocaleString()}</td>
                      <td>{c.totals.conversions.toLocaleString()}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
