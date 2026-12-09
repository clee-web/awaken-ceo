import { requireOrg } from "@/lib/auth";
import { db } from "@/lib/db";
import { getPlanForOrg } from "@/lib/limits";
import { currentPeriod } from "@/lib/plans";
import { Card, PageHeader, Badge } from "@/components/ui";
import { OrganizationForm, ProfileForm } from "@/components/settings/forms";
import TeamManager from "@/components/settings/team";
import { shortDate } from "@/lib/format";

export default async function SettingsPage() {
  const ctx = await requireOrg();
  const orgId = ctx.organization.id;
  const canManage = ["owner", "admin"].includes(ctx.role);

  const [org, plan, memberships, activity, usageRows] = await Promise.all([
    db.organization.findUniqueOrThrow({ where: { id: orgId }, select: { name: true, billingEmail: true, slug: true, createdAt: true } }),
    getPlanForOrg(orgId),
    db.organizationMember.findMany({
      where: { organizationId: orgId },
      include: { user: { select: { id: true, name: true, email: true } } },
      orderBy: { createdAt: "asc" },
    }),
    db.activityLog.findMany({ where: { organizationId: orgId }, orderBy: { createdAt: "desc" }, take: 12 }),
    db.usageRecord.groupBy({ by: ["metric"], where: { organizationId: orgId, period: currentPeriod() }, _sum: { amount: true } }),
  ]);

  const used = new Map(usageRows.map((r) => [r.metric, r._sum.amount ?? 0]));
  const limits = [
    { label: "SEO audits this month", used: used.get("audit") ?? 0, max: plan.maxAuditsPerMonth },
    { label: "AI generations this month", used: used.get("ai_generation") ?? 0, max: plan.aiCreditsPerMonth },
    { label: "Campaigns", used: used.get("campaign") ?? 0, max: plan.maxCampaigns },
  ];

  return (
    <div>
      <PageHeader title="Settings" subtitle="Workspace, profile, team access and plan usage. Organization ID is used for data isolation on every query." />

      <div className="grid gap-4 xl:grid-cols-2">
        <Card className="p-5">
          <h2 className="mb-1 text-[14px] font-semibold text-ink">Organization</h2>
          <p className="mb-4 text-[12px] text-muted">
            {org.name} · <span className="font-mono text-[11px] text-cyan">{org.slug}</span> · created {shortDate(org.createdAt)}
          </p>
          <OrganizationForm name={org.name} billingEmail={org.billingEmail ?? ""} canManage={canManage} />
        </Card>

        <Card className="p-5">
          <h2 className="mb-1 text-[14px] font-semibold text-ink">Your profile</h2>
          <p className="mb-4 text-[12px] text-muted">
            Signed in as {ctx.user.email} · role <Badge status={ctx.role} />
          </p>
          <ProfileForm name={ctx.user.name} />
          <div className="mt-5 border-t border-line pt-4">
            <h3 className="text-[12px] font-medium text-ink">Plan usage — {plan.name}</h3>
            <div className="mt-2 space-y-2">
              {limits.map((l) => (
                <div key={l.label} className="flex items-center justify-between text-[12px]">
                  <span className="text-muted">{l.label}</span>
                  <span className="text-ink">{l.used} / {l.max}</span>
                </div>
              ))}
            </div>
          </div>
        </Card>

        <Card className="p-5 xl:col-span-2">
          <h2 className="mb-1 text-[14px] font-semibold text-ink">Team</h2>
          <p className="mb-4 text-[12px] text-muted">Owners and admins manage access. Every member only sees data belonging to this organization.</p>
          <TeamManager
            members={memberships.map((m) => ({
              id: m.id,
              userId: m.userId,
              name: m.user.name,
              email: m.user.email,
              role: m.role,
              createdAt: m.createdAt.toISOString(),
            }))}
            actorRole={ctx.role}
            actorId={ctx.user.id}
            canManage={canManage}
            limit={plan.maxTeamMembers}
          />
        </Card>

        <Card className="p-5 xl:col-span-2">
          <h2 className="mb-3 text-[14px] font-semibold text-ink">Recent activity</h2>
          {activity.length === 0 ? (
            <p className="text-[12px] text-muted">No activity recorded yet.</p>
          ) : (
            <ul className="divide-y divide-line text-[12px]">
              {activity.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-3 py-2">
                  <span className="text-ink">{a.action.replace(/\./g, " · ")}{a.detail ? <span className="text-muted"> — {a.detail}</span> : null}</span>
                  <span className="shrink-0 text-[11px] text-muted">{shortDate(a.createdAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
