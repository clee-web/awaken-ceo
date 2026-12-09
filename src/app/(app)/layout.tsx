import { requireOrg } from "@/lib/auth";
import { db } from "@/lib/db";
import { getPlanForOrg } from "@/lib/limits";
import Sidebar from "@/components/shell/sidebar";
import Topbar from "@/components/shell/topbar";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireOrg();
  const [plan, unread] = await Promise.all([
    getPlanForOrg(ctx.organization.id),
    db.notification.count({ where: { organizationId: ctx.organization.id, read: false } }),
  ]);
  return (
    <div className="min-h-screen">
      <Sidebar isAdmin={ctx.user.isAdmin} />
      <div className="lg:pl-60">
        <Topbar
          user={{ name: ctx.user.name, email: ctx.user.email }}
          organizations={ctx.organizations}
          activeOrgId={ctx.organization.id}
          planName={plan.name}
          unread={unread}
        />
        {!ctx.user.emailVerified ? (
          <div className="border-b border-amber/30 bg-amber/10 px-5 py-2 text-[12px] text-amber">
            Your email is not verified yet. In development the verification link is shown right after registration.
          </div>
        ) : null}
        <main className="mx-auto max-w-[1400px] px-5 py-6">{children}</main>
      </div>
      <nav className="fixed bottom-0 left-0 right-0 z-30 flex items-center justify-around border-t border-line bg-sidebar px-2 py-1.5 lg:hidden">
        {[
          { href: "/dashboard", label: "Home" },
          { href: "/campaigns", label: "Ads" },
          { href: "/seo", label: "SEO" },
          { href: "/keywords", label: "Keywords" },
          { href: "/settings", label: "Settings" },
        ].map((item) => (
          <a key={item.href} href={item.href} className="rounded-lg px-3 py-1.5 text-[11px] text-muted hover:bg-white/5 hover:text-ink">
            {item.label}
          </a>
        ))}
      </nav>
    </div>
  );
}
