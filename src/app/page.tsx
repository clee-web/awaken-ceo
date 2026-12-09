import Link from "next/link";
import { ArrowRight, BarChart3, Bot, Globe2, Search, ShieldCheck, Wallet, Zap } from "lucide-react";
import { getSessionUser } from "@/lib/auth";

export default async function Landing() {
  const user = await getSessionUser();
  const modules = [
    { icon: Globe2, title: "Traffic acquisition", body: "Launch campaigns on Google Ads, Meta, TikTok, email and the Awaken referral network — in your own ad accounts." },
    { icon: Search, title: "Technical SEO audits", body: "A real crawler checks HTTP status, canonicals, indexing, metadata, links and Core Web Vitals on every page." },
    { icon: BarChart3, title: "First-party analytics", body: "Session, UTM and conversion tracking measured by the Awaken tracker on your site — no guessing." },
    { icon: Bot, title: "AI that sees your data", body: "An assistant grounded in your actual audits, keyword positions and campaign results." },
    { icon: Wallet, title: "Transparent billing", body: "Stripe subscriptions and M-Pesa wallet top-ups with server-verified webhooks." },
    { icon: ShieldCheck, title: "Honest by design", body: "Disconnected APIs never appear connected. No fabricated traffic, rankings, scores or payments." },
  ];
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 border-b border-line/70 bg-bg/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
          <div className="flex items-center gap-2.5">
            <div className="flex size-8 items-center justify-center rounded-lg bg-gradient-to-br from-purple to-blue">
              <Zap className="size-4 text-white" />
            </div>
            <div className="leading-tight">
              <div className="text-sm font-semibold tracking-wide">AWAKEN</div>
              <div className="text-[10px] uppercase tracking-[0.18em] text-muted">Traffic &amp; SEO</div>
            </div>
          </div>
          <nav className="flex items-center gap-2">
            {user ? (
              <Link href="/dashboard" className="btn btn-primary">
                Open dashboard <ArrowRight className="size-3.5" />
              </Link>
            ) : (
              <>
                <Link href="/login" className="btn btn-ghost">
                  Sign in
                </Link>
                <Link href="/register" className="btn btn-primary">
                  Start free <ArrowRight className="size-3.5" />
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <section className="grid-glow border-b border-line/60">
        <div className="mx-auto max-w-6xl px-5 py-20 text-center">
          <div className="mx-auto mb-5 inline-flex items-center gap-2 rounded-full border border-line bg-surface/60 px-3 py-1 text-[12px] text-muted">
            <span className="size-1.5 rounded-full bg-green" /> Operational growth platform — real APIs, real records
          </div>
          <h1 className="mx-auto max-w-3xl text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">
            Real visitors. Real rankings.
            <span className="bg-gradient-to-r from-purple via-blue to-cyan bg-clip-text text-transparent"> Measurable growth.</span>
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-[15px] leading-relaxed text-muted">
            Awaken Traffic &amp; SEO connects your ad accounts, crawls your website, tracks visitors and conversions on your own site, and tells you exactly what to fix — with data you can verify.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link href={user ? "/dashboard" : "/register"} className="btn btn-primary h-11 px-6 text-sm">
              {user ? "Go to dashboard" : "Create your workspace"} <ArrowRight className="size-4" />
            </Link>
            <Link href="/login" className="btn h-11 px-6 text-sm">
              Sign in
            </Link>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-16">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {modules.map((m) => (
            <div key={m.title} className="card p-5 transition-colors hover:border-purple/40">
              <m.icon className="size-5 text-purple" />
              <div className="mt-3 text-sm font-semibold">{m.title}</div>
              <p className="mt-1.5 text-[13px] leading-relaxed text-muted">{m.body}</p>
            </div>
          ))}
        </div>
      </section>

      <footer className="border-t border-line/60 py-8">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 text-[12px] text-muted">
          <span>© {new Date().getFullYear()} Awaken Technology. All rights reserved.</span>
          <span className="flex items-center gap-3">
            <Link href="/privacy" className="hover:text-ink">Privacy</Link>
            <Link href="/terms" className="hover:text-ink">Terms</Link>
            <span className="hidden sm:inline">Consent-aware tracking · SSRF-safe crawling · Tenant-isolated data</span>
          </span>
        </div>
      </footer>
    </div>
  );
}
