import Link from "next/link";
import { requireOrg } from "@/lib/auth";
import { db } from "@/lib/db";
import { CHANNELS, connectionStatus } from "@/lib/providers";
import { Empty, PageHeader } from "@/components/ui";
import CampaignWizard from "@/components/campaigns/wizard";

export default async function NewCampaignPage() {
  const ctx = await requireOrg();
  const [websites, connections] = await Promise.all([
    db.website.findMany({ where: { organizationId: ctx.organization.id }, select: { id: true, name: true, url: true, status: true }, orderBy: { createdAt: "asc" } }),
    connectionStatus(ctx.organization.id),
  ]);

  const channels = CHANNELS.map((c) => ({
    id: c.id,
    name: c.name,
    blurb: c.blurb,
    builtin: c.builtin,
    docsUrl: c.docsUrl,
    status: connections[c.id]?.status ?? "disconnected",
    accountName: connections[c.id]?.accountName ?? null,
  }));

  return (
    <div>
      <PageHeader title="New campaign" subtitle="Eight steps from website to provider-confirmed campaign." />
      {websites.length === 0 ? (
        <Empty
          title="Add a website first"
          body="Campaigns send traffic to a landing page on one of your websites. Add and verify a website to continue."
          action={<Link href="/websites" className="btn btn-primary">Add a website</Link>}
        />
      ) : (
        <CampaignWizard websites={websites} channels={channels} />
      )}
    </div>
  );
}
