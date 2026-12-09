import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { recentJobs } from "@/lib/jobs/queue";
import { Badge, Card, PageHeader, Stat } from "@/components/ui";
import { ToggleOrgSuspend, ToggleUserSuspend, RetryJob } from "@/components/admin/admin-actions";
import { money, shortDate, dateTime } from "@/lib/format";

export default async function AdminPage() {
  const user = await requireUser();
  if (!user.isAdmin) redirect("/dashboard");

  const [users, orgs, jobs, apiFailures, revenue, activeSubs] = await Promise.all([
    db.user.findMany({ orderBy: { createdAt: "desc" }, take: 20, select: { id: true, name: true, email: true, isAdmin: true, suspended: true, createdAt: true } }),
    db.organization.findMany({
      orderBy: { createdAt: "desc" },
      take: 50,
      select: { id: true, name: true, slug: true, planId: true, suspended: true, createdAt: true, _count: { select: { members: true, websites: true } } },
    }),
    recentJobs(15),
    db.apiLog.findMany({ where: { OR: [{ error: { not: null } }, { status: { gte: 500 } }] }, orderBy: { createdAt: "desc" }, take: 10 }),
    db.transaction.aggregate({ where: { status: "succeeded" }, _sum: { amountCents: true }, _count: true }),
    db.subscription.count({ where: { status: "active", provider: { not: "none" } } }),
  ]);

  const totals = await Promise.all([
    db.user.count(),
    db.organization.count(),
    db.organization.count({ where: { suspended: true } }),
  ]);

  return (
    <div>
      <PageHeader
        title="Platform administration"
        subtitle="Restricted console. Every action here is written to the platform audit log. Admin rights come from the ADMIN_EMAILS environment variable only."
      />

      <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Users" value={totals[0]} hint={`${totals[2]} suspended org(s)`} />
        <Stat label="Organizations" value={totals[1]} />
        <Stat label="Paid subscriptions" value={activeSubs} />
        <Stat label="Verified revenue" value={money(revenue._sum.amountCents ?? 0)} hint={`${revenue._count} succeeded transaction(s)`} />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card className="p-5 xl:col-span-2">
          <h2 className="mb-3 text-[14px] font-semibold text-ink">Organizations</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[12px]">
              <thead className="text-[11px] uppercase tracking-wider text-muted">
                <tr>
                  <th className="py-2 pr-3 font-medium">Organization</th>
                  <th className="py-2 pr-3 font-medium">Plan</th>
                  <th className="py-2 pr-3 font-medium">Members</th>
                  <th className="py-2 pr-3 font-medium">Websites</th>
                  <th className="py-2 pr-3 font-medium">Created</th>
                  <th className="py-2 pr-3 font-medium">Status</th>
                  <th className="py-2 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody>
                {orgs.map((o) => (
                  <tr key={o.id} className="border-t border-line">
                    <td className="py-2.5 pr-3">
                      <div className="text-ink">{o.name}</div>
                      <div className="font-mono text-[10px] text-muted">{o.slug}</div>
                    </td>
                    <td className="py-2.5 pr-3 text-muted">{o.planId ?? "free"}</td>
                    <td className="py-2.5 pr-3 text-muted">{o._count.members}</td>
                    <td className="py-2.5 pr-3 text-muted">{o._count.websites}</td>
                    <td className="py-2.5 pr-3 text-muted">{shortDate(o.createdAt)}</td>
                    <td className="py-2.5 pr-3">
                      <Badge status={o.suspended ? "suspended" : "active"} />
                    </td>
                    <td className="py-2.5 text-right">
                      <ToggleOrgSuspend id={o.id} suspended={o.suspended} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card className="p-5">
          <h2 className="mb-3 text-[14px] font-semibold text-ink">Recent users</h2>
          <ul className="divide-y divide-line text-[12px]">
            {users.map((u) => (
              <li key={u.id} className="flex items-center justify-between gap-3 py-2">
                <div>
                  <div className="text-ink">
                    {u.name} {u.isAdmin ? <span className="text-[10px] text-purple">admin</span> : null}
                  </div>
                  <div className="text-[11px] text-muted">{u.email}</div>
                </div>
                <ToggleUserSuspend id={u.id} suspended={u.suspended} self={u.id === user.id} />
              </li>
            ))}
          </ul>
        </Card>

        <Card className="p-5">
          <h2 className="mb-3 text-[14px] font-semibold text-ink">Background jobs</h2>
          {jobs.length === 0 ? (
            <p className="text-[12px] text-muted">No jobs yet.</p>
          ) : (
            <ul className="divide-y divide-line text-[12px]">
              {jobs.map((j) => (
                <li key={j.id} className="flex items-center justify-between gap-3 py-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-ink">{j.type}</span>
                      <Badge status={j.status} />
                    </div>
                    <div className="truncate text-[11px] text-muted">
                      {j.error ? j.error : `attempts ${j.attempts}/${j.maxAttempts}`}
                    </div>
                  </div>
                  {j.status === "failed" || j.status === "dead" ? <RetryJob id={j.id} /> : null}
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="p-5 xl:col-span-2">
          <h2 className="mb-3 text-[14px] font-semibold text-ink">API failures</h2>
          {apiFailures.length === 0 ? (
            <p className="text-[12px] text-muted">No recorded provider failures.</p>
          ) : (
            <ul className="divide-y divide-line text-[12px]">
              {apiFailures.map((a) => (
                <li key={a.id} className="py-2">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-ink">
                      {a.provider} · {a.method} {a.path} {a.status ? `→ ${a.status}` : ""}
                    </span>
                    <span className="text-[11px] text-muted">{dateTime(a.createdAt)}</span>
                  </div>
                  {a.error ? <div className="text-[11px] text-rose">{a.error}</div> : null}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
