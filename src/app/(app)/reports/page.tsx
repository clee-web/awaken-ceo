import { requireOrg } from "@/lib/auth";
import { db } from "@/lib/db";
import { Badge, Card, Empty, PageHeader } from "@/components/ui";
import ReportForm from "@/components/reports/report-form";
import { timeAgo } from "@/lib/format";

export default async function ReportsPage() {
  const ctx = await requireOrg();
  const [websites, reports] = await Promise.all([
    db.website.findMany({ where: { organizationId: ctx.organization.id }, select: { id: true, name: true } }),
    db.report.findMany({
      where: { organizationId: ctx.organization.id },
      include: { website: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
  ]);

  return (
    <div>
      <PageHeader
        title="Reports"
        subtitle="White-label PDF reports built only from persisted audit, traffic and campaign records."
      />

      <Card className="mb-4">
        <div className="card-head"><span className="card-title">New report</span></div>
        <div className="p-5">
          {websites.length === 0 ? (
            <p className="text-[13px] text-muted">Add a website to generate reports.</p>
          ) : (
            <ReportForm websites={websites} />
          )}
          <p className="mt-2 text-[11px] text-muted">Generation runs in the background queue. The PDF appears here when ready.</p>
        </div>
      </Card>

      <Card>
        <div className="card-head"><span className="card-title">Report history</span></div>
        {reports.length === 0 ? (
          <div className="p-5"><Empty title="No reports yet" body="Choose a report type and generate your first PDF." /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead><tr><th>Title</th><th>Type</th><th>Website</th><th>Status</th><th>Created</th><th></th></tr></thead>
              <tbody>
                {reports.map((r) => (
                  <tr key={r.id}>
                    <td className="font-medium">{r.title}</td>
                    <td className="text-muted">{r.kind}</td>
                    <td className="text-muted">{r.website?.name ?? "All websites"}</td>
                    <td><Badge status={r.status} /></td>
                    <td className="text-muted">{timeAgo(r.createdAt)}</td>
                    <td>
                      {r.status === "completed" ? (
                        <a className="text-[12px] text-cyan hover:underline" href={`/api/reports/${r.id}/download`}>Download PDF</a>
                      ) : r.status === "failed" ? (
                        <span className="text-[11px] text-rose">Generation failed</span>
                      ) : (
                        <span className="text-[11px] text-muted">Preparing…</span>
                      )}
                    </td>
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
