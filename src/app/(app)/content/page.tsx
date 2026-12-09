import Link from "next/link";
import { requireOrg } from "@/lib/auth";
import { db } from "@/lib/db";
import { openaiConfigured } from "@/lib/integrations/openai";
import { Badge, Card, Empty, PageHeader } from "@/components/ui";
import ContentStudio from "@/components/content/studio";
import ProjectActions from "@/components/content/project-actions";
import { timeAgo } from "@/lib/format";

export default async function ContentPage() {
  const ctx = await requireOrg();
  const [websites, projects, wpIntegrations] = await Promise.all([
    db.website.findMany({ where: { organizationId: ctx.organization.id }, select: { id: true, name: true } }),
    db.contentProject.findMany({
      where: { organizationId: ctx.organization.id },
      include: { website: { select: { name: true } } },
      orderBy: { updatedAt: "desc" },
      take: 30,
    }),
    db.websiteIntegration.findMany({
      where: { kind: "wordpress", status: "connected", website: { organizationId: ctx.organization.id } },
      select: { websiteId: true },
    }),
  ]);
  const wpConnected = new Set(wpIntegrations.map((i) => i.websiteId));

  return (
    <div>
      <PageHeader
        title="Content studio"
        subtitle="Generate briefs, drafts and copy grounded in your SEO data. Everything is saved as a draft and pushed to WordPress only after you approve it."
        actions={<Link href="/ai" className="btn">AI assistant</Link>}
      />

      <Card className="mb-4">
        <div className="card-head"><span className="card-title">Generate content</span><span className="text-[11px] text-muted">OpenAI</span></div>
        <div className="p-5">
          {websites.length === 0 ? (
            <p className="text-[13px] text-muted">Add a website first so the assistant can use your audit and ranking data. <Link href="/websites" className="text-cyan hover:underline">Add a website →</Link></p>
          ) : (
            <ContentStudio websites={websites} configured={openaiConfigured()} />
          )}
        </div>
      </Card>

      <Card>
        <div className="card-head"><span className="card-title">Content projects</span><span className="text-[11px] text-muted">approve before publishing</span></div>
        {projects.length === 0 ? (
          <div className="p-5">
            <Empty title="No content projects" body="Generate a brief or draft above, edit it, then save it as a project. Writing is never published automatically." />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr><th>Title</th><th>Website</th><th>Type</th><th>Status</th><th>Updated</th><th>Actions</th></tr>
              </thead>
              <tbody>
                {projects.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <details>
                        <summary className="cursor-pointer text-[12px] font-medium">{p.title}</summary>
                        <pre className="mt-2 max-h-64 max-w-2xl overflow-auto whitespace-pre-wrap rounded-lg border border-line bg-surface-2 p-3 font-sans text-[11px] leading-relaxed text-muted">{p.body}</pre>
                      </details>
                    </td>
                    <td className="text-muted">{p.website.name}</td>
                    <td className="text-muted">{p.contentType}</td>
                    <td><Badge status={p.status} /></td>
                    <td className="text-muted">{timeAgo(p.updatedAt)}</td>
                    <td><ProjectActions projectId={p.id} status={p.status} wpConnected={wpConnected.has(p.websiteId)} /></td>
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
