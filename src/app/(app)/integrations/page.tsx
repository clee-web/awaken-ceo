import Link from "next/link";
import { requireOrg } from "@/lib/auth";
import { CHANNELS, connectionStatus } from "@/lib/providers";
import { Card, PageHeader } from "@/components/ui";
import ProviderConnect from "@/components/integrations/provider-connect";
import { dataForSeoConfigured } from "@/lib/integrations/keywords";
import { openaiConfigured } from "@/lib/integrations/openai";
import { pagespeedConfigured } from "@/lib/integrations/pagespeed";
import { gscConfigured } from "@/lib/integrations/gsc";
import { stripeConfigured } from "@/lib/billing/stripe";
import { mpesaConfigured } from "@/lib/billing/mpesa";

export default async function IntegrationsPage() {
  const ctx = await requireOrg();
  const connections = await connectionStatus(ctx.organization.id);
  const canManage = ["owner", "admin"].includes(ctx.role);

  const serverIntegrations = [
    {
      name: "Keyword research (DataForSEO)",
      ok: dataForSeoConfigured(),
      env: "DATAFORSEO_LOGIN · DATAFORSEO_PASSWORD",
      desc: "Real search volume, CPC and difficulty for keyword research. Values are never invented.",
    },
    {
      name: "Rank tracking (SerpApi)",
      ok: !!process.env.SERPAPI_KEY,
      env: "SERPAPI_KEY",
      desc: "Daily Google position checks for tracked keywords. Uses the official API, not scraping.",
    },
    {
      name: "AI assistant (OpenAI)",
      ok: openaiConfigured(),
      env: "OPENAI_API_KEY",
      desc: "Grounded recommendations from your audit, traffic and campaign data.",
    },
    {
      name: "PageSpeed Insights",
      ok: pagespeedConfigured(),
      env: "PAGESPEED_API_KEY",
      desc: "Core Web Vitals measured during audits. Without it, performance stays unmeasured.",
    },
    {
      name: "Google Search Console (OAuth app)",
      ok: gscConfigured(),
      env: "GOOGLE_OAUTH_CLIENT_ID · GOOGLE_OAUTH_CLIENT_SECRET",
      desc: "Connect per website from the website page to import real clicks and impressions.",
    },
    {
      name: "Stripe billing",
      ok: stripeConfigured(),
      env: "STRIPE_SECRET_KEY · STRIPE_WEBHOOK_SECRET",
      desc: "Card checkout for subscriptions and wallet top-ups with signature-verified webhooks.",
    },
    {
      name: "M-Pesa (Daraja)",
      ok: mpesaConfigured(),
      env: "MPESA_CONSUMER_KEY · MPESA_CONSUMER_SECRET · MPESA_PASSKEY · MPESA_SHORTCODE",
      desc: "STK push top-ups for Kenyan customers; wallet is credited only after a verified callback.",
    },
  ];

  return (
    <div>
      <PageHeader
        title="Integrations"
        subtitle="Connect real accounts and services. A provider is only shown as connected after its API confirms valid credentials."
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">Traffic & distribution providers</h2>
        <Link href="/campaigns/new" className="text-[12px] text-cyan hover:underline">Create a campaign →</Link>
      </div>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {CHANNELS.map((c) => {
          const conn = connections[c.id];
          if (c.builtin) {
            return (
              <div key={c.id} className="rounded-xl border border-line bg-surface-2 p-4">
                <div className="flex items-center gap-2">
                  <span className="text-[13px] font-medium">{c.name}</span>
                  <span className="badge border-green/40 bg-green/10 text-green"><span className="size-1.5 rounded-full bg-current" /> built-in</span>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-muted">{c.blurb}</p>
                <p className="mt-2 text-[11px] text-muted">Measured by the Awaken tracker on your website — no external account needed.</p>
              </div>
            );
          }
          return (
            <ProviderConnect
              key={c.id}
              channel={c.id}
              name={c.name}
              blurb={c.blurb}
              docsUrl={c.docsUrl}
              fields={c.credentialFields}
              status={conn?.status ?? "disconnected"}
              accountName={conn?.accountName ?? null}
              lastError={conn?.lastError ?? null}
              lastVerifiedAt={conn?.lastVerifiedAt ? conn.lastVerifiedAt.toISOString() : null}
              canManage={canManage}
            />
          );
        })}
      </div>

      <Card className="mt-6">
        <div className="card-head">
          <span className="card-title">Server-configured services</span>
          <span className="text-[11px] text-muted">set in .env — read-only here</span>
        </div>
        <div className="grid gap-3 p-5 md:grid-cols-2 xl:grid-cols-3">
          {serverIntegrations.map((s) => (
            <div key={s.name} className="rounded-lg border border-line bg-surface-2 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-medium">{s.name}</span>
                <span className={`badge ${s.ok ? "border-green/40 bg-green/10 text-green" : "border-line bg-white/5 text-muted"}`}>
                  <span className="size-1.5 rounded-full bg-current" /> {s.ok ? "configured" : "not configured"}
                </span>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-muted">{s.desc}</p>
              <p className="mt-1.5 font-mono text-[10px] text-muted">{s.env}</p>
            </div>
          ))}
        </div>
        <div className="border-t border-line px-5 py-3 text-[11px] text-muted">
          WordPress and Search Console are connected per website. Open a website from{" "}
          <Link href="/websites" className="text-cyan hover:underline">Websites</Link> to manage them.
        </div>
      </Card>
    </div>
  );
}
