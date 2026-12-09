import { Bell } from "lucide-react";
import { requireOrg } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, Empty, PageHeader } from "@/components/ui";
import MarkAllRead from "@/components/shell/mark-all-read";
import { shortDate } from "@/lib/format";

const LEVEL_CLASS: Record<string, string> = {
  info: "border-blue/30 bg-blue/10 text-blue",
  success: "border-green/30 bg-green/10 text-green",
  warning: "border-amber/30 bg-amber/10 text-amber",
  error: "border-rose/30 bg-rose/10 text-rose",
};

export default async function NotificationsPage() {
  const ctx = await requireOrg();
  const [notifications, unread] = await Promise.all([
    db.notification.findMany({ where: { organizationId: ctx.organization.id }, orderBy: { createdAt: "desc" }, take: 100 }),
    db.notification.count({ where: { organizationId: ctx.organization.id, read: false } }),
  ]);

  return (
    <div>
      <PageHeader
        title="Notifications"
        subtitle="System notices for this workspace — audit results, campaign confirmations, payment confirmations and plan limits."
        actions={<MarkAllRead unread={unread} />}
      />
      {notifications.length === 0 ? (
        <Empty
          title="No notifications yet"
          body="We only send notices for real events: completed audits, provider-confirmed campaign changes and verified payments."
          action={<Bell className="size-5 text-muted" />}
        />
      ) : (
        <Card className="divide-y divide-line">
          {notifications.map((n) => (
            <div key={n.id} className={`flex gap-3 px-5 py-3.5 ${n.read ? "opacity-70" : ""}`}>
              <span className={`mt-0.5 h-fit rounded-md border px-1.5 py-0.5 text-[10px] uppercase tracking-wide ${LEVEL_CLASS[n.level] ?? LEVEL_CLASS.info}`}>
                {n.level}
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-[13px] font-medium text-ink">{n.title}</div>
                <p className="mt-0.5 text-[12px] leading-relaxed text-muted">{n.body}</p>
              </div>
              <div className="shrink-0 text-right">
                <div className="text-[11px] text-muted">{shortDate(n.createdAt)}</div>
                {!n.read ? <span className="mt-1 inline-block size-1.5 rounded-full bg-cyan" aria-label="Unread" /> : null}
              </div>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}
