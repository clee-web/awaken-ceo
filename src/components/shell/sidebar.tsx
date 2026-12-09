"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Bot,
  FileText,
  Globe2,
  Link2,
  Megaphone,
  Plug,
  Search,
  Settings,
  Shield,
  Sparkles,
  Sprout,
  Target,
  Wallet,
  Zap,
} from "lucide-react";

const sections: { title: string; items: { href: string; label: string; icon: React.ComponentType<{ className?: string }> }[] }[] = [
  {
    title: "Overview",
    items: [
      { href: "/dashboard", label: "Dashboard", icon: BarChart3 },
      { href: "/websites", label: "Websites", icon: Globe2 },
    ],
  },
  {
    title: "Acquire",
    items: [
      { href: "/campaigns", label: "Campaigns", icon: Megaphone },
      { href: "/integrations", label: "Integrations", icon: Plug },
    ],
  },
  {
    title: "Optimize",
    items: [
      { href: "/seo", label: "SEO audits", icon: Search },
      { href: "/organic", label: "Organic growth", icon: Sprout },
      { href: "/keywords", label: "Keywords & ranks", icon: Target },
      { href: "/ai", label: "AI assistant", icon: Bot },
      { href: "/content", label: "Content", icon: FileText },
      { href: "/backlinks", label: "Backlinks", icon: Link2 },
      { href: "/competitors", label: "Competitors", icon: Sparkles },
    ],
  },
  {
    title: "Measure",
    items: [
      { href: "/reports", label: "Reports", icon: FileText },
      { href: "/billing", label: "Billing", icon: Wallet },
    ],
  },
  {
    title: "System",
    items: [
      { href: "/settings", label: "Settings", icon: Settings },
    ],
  },
];

export default function Sidebar({ isAdmin }: { isAdmin: boolean }) {
  const pathname = usePathname();
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-line bg-sidebar lg:flex">
      <Link href="/dashboard" className="flex h-16 items-center gap-2.5 border-b border-line px-5">
        <div className="flex size-8 items-center justify-center rounded-lg bg-gradient-to-br from-purple to-blue">
          <Zap className="size-4 text-white" />
        </div>
        <div className="leading-tight">
          <div className="text-[13px] font-semibold tracking-wide">AWAKEN</div>
          <div className="text-[9px] uppercase tracking-[0.2em] text-muted">Traffic &amp; SEO</div>
        </div>
      </Link>
      <nav className="flex-1 overflow-y-auto px-3 py-4">
        {sections.map((section) => (
          <div key={section.title} className="mb-4">
            <div className="mb-1.5 px-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted/70">{section.title}</div>
            <div className="space-y-0.5">
              {section.items.map((item) => {
                const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] transition-colors ${
                      active ? "bg-purple/15 text-white" : "text-muted hover:bg-white/5 hover:text-ink"
                    }`}
                  >
                    <item.icon className={`size-4 ${active ? "text-purple" : ""}`} />
                    {item.label}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
        {isAdmin ? (
          <div className="mb-4">
            <div className="mb-1.5 px-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted/70">Admin</div>
            <Link
              href="/admin"
              className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] transition-colors ${
                pathname.startsWith("/admin") ? "bg-purple/15 text-white" : "text-muted hover:bg-white/5 hover:text-ink"
              }`}
            >
              <Shield className={`size-4 ${pathname.startsWith("/admin") ? "text-purple" : ""}`} />
              Admin console
            </Link>
          </div>
        ) : null}
      </nav>
      <div className="border-t border-line p-4 text-[11px] leading-relaxed text-muted">
        Real data only.<br />No simulated traffic or scores.
      </div>
    </aside>
  );
}
