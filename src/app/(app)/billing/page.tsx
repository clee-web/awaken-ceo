import { Check, CreditCard } from "lucide-react";
import { requireOrg } from "@/lib/auth";
import { db } from "@/lib/db";
import { PLANS, PLAN_ORDER } from "@/lib/plans";
import { getPlanForOrg } from "@/lib/limits";
import { stripeConfigured } from "@/lib/billing/stripe";
import { mpesaConfigured } from "@/lib/billing/mpesa";
import { Badge, Card, PageHeader } from "@/components/ui";
import { PlanCheckout, TopUpForm } from "@/components/billing/billing";
import DevPlanSwitch from "@/components/billing/dev-plan-switch";
import { money, shortDate } from "@/lib/format";

export default async function BillingPage({ searchParams }: PageProps<"/billing">) {
  const ctx = await requireOrg();
  const sp = await searchParams;
  const [currentPlan, subscription, wallet, transactions, invoices] = await Promise.all([
    getPlanForOrg(ctx.organization.id),
    db.subscription.findUnique({ where: { organizationId: ctx.organization.id } }),
    db.wallet.findUnique({ where: { organizationId: ctx.organization.id } }),
    db.transaction.findMany({ where: { organizationId: ctx.organization.id }, orderBy: { createdAt: "desc" }, take: 15 }),
    db.invoice.findMany({ where: { organizationId: ctx.organization.id }, orderBy: { createdAt: "desc" }, take: 10 }),
  ]);

  const banner =
    sp.checkout === "success"
      ? "Checkout completed. Your plan is activated only after Stripe's signed webhook confirms the payment — usually within seconds."
      : sp.checkout === "cancelled"
        ? "Checkout was cancelled. No charge was made."
        : sp.topup === "success"
          ? "Payment received. Wallet credits are applied only after the provider's verified confirmation."
          : sp.topup === "cancelled"
            ? "Top-up cancelled. No charge was made."
            : null;

  return (
    <div>
      <PageHeader title="Billing & wallet" subtitle="Subscription plans, ad wallet top-ups and payment history. Nothing is credited without provider verification." />

      {banner ? <div className="mb-4 rounded-lg border border-cyan/40 bg-cyan/10 px-4 py-2.5 text-[12px] text-cyan">{banner}</div> : null}

      {process.env.NODE_ENV !== "production" ? <DevPlanSwitch current={currentPlan.code} /> : null}

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <div className="card-head">
            <span className="card-title">Plans</span>
            <span className="text-[11px] text-muted">Current: {currentPlan.name}{subscription ? ` · renews ${subscription.currentPeriodEnd ? shortDate(subscription.currentPeriodEnd) : "—"}` : ""}</span>
          </div>
          <div className="grid gap-3 p-5 sm:grid-cols-2">
            {PLAN_ORDER.map((code) => {
              const plan = PLANS[code];
              const isCurrent = currentPlan.code === code;
              return (
                <div key={code} className={`rounded-xl border p-4 ${isCurrent ? "border-purple bg-purple/5" : "border-line bg-surface-2"}`}>
                  <div className="flex items-center justify-between">
                    <div className="text-[13px] font-semibold">{plan.name}</div>
                    {isCurrent ? <span className="badge border-purple/40 bg-purple/10 text-purple">current</span> : null}
                  </div>
                  <div className="mt-1 text-xl font-semibold">
                    {plan.priceCents === 0 ? "Free" : money(plan.priceCents)}
                    {plan.priceCents > 0 ? <span className="text-[11px] font-normal text-muted"> /mo</span> : null}
                  </div>
                  <ul className="mt-2 space-y-1 text-[11px] text-muted">
                    {plan.features.map((f) => (
                      <li key={f} className="flex items-start gap-1.5"><Check className="mt-0.5 size-3 text-green" /> {f}</li>
                    ))}
                  </ul>
                  <div className="mt-3">
                    {isCurrent ? (
                      <button className="btn w-full" disabled>Current plan</button>
                    ) : code === "free" ? (
                      <button className="btn w-full" disabled>Contact support to downgrade</button>
                    ) : (
                      <PlanCheckout planCode={code} label={`Upgrade to ${plan.name}`} disabled={!stripeConfigured()} />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          {!stripeConfigured() ? (
            <p className="border-t border-line px-5 py-2.5 text-[11px] text-amber">Card payments are not configured. Set STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET to enable checkout.</p>
          ) : null}
        </Card>

        <Card>
          <div className="card-head"><span className="card-title">Ad wallet</span></div>
          <div className="p-5">
            <div className="rounded-lg border border-line bg-surface-2 px-4 py-3">
              <div className="text-[10px] uppercase tracking-wider text-muted">Balance</div>
              <div className="mt-0.5 text-2xl font-semibold">{money(wallet?.balanceCents ?? 0, wallet?.currency ?? "USD")}</div>
            </div>
            <div className="mt-4">
              <TopUpForm stripeEnabled={stripeConfigured()} mpesaEnabled={mpesaConfigured()} />
            </div>
          </div>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Card>
          <div className="card-head"><span className="card-title">Transactions</span></div>
          {transactions.length === 0 ? (
            <p className="p-5 text-[12px] text-muted">No transactions yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="table">
                <thead><tr><th>Date</th><th>Description</th><th>Amount</th><th>Status</th></tr></thead>
                <tbody>
                  {transactions.map((t) => (
                    <tr key={t.id}>
                      <td className="text-muted">{shortDate(t.createdAt)}</td>
                      <td>{t.description}<div className="text-[10px] text-muted">{t.kind} · {t.provider}</div></td>
                      <td>{money(t.amountCents, t.currency)}</td>
                      <td><Badge status={t.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card>
          <div className="card-head"><span className="card-title">Invoices</span><CreditCard className="size-3.5 text-muted" /></div>
          {invoices.length === 0 ? (
            <p className="p-5 text-[12px] text-muted">No invoices yet. Subscription invoices appear here after payment confirmation.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="table">
                <thead><tr><th>Number</th><th>Date</th><th>Amount</th><th>Status</th></tr></thead>
                <tbody>
                  {invoices.map((i) => (
                    <tr key={i.id}>
                      <td className="font-mono text-[11px]">{i.number}</td>
                      <td className="text-muted">{shortDate(i.createdAt)}</td>
                      <td>{money(i.amountCents, i.currency)}</td>
                      <td><Badge status={i.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      <p className="mt-3 text-[10px] leading-relaxed text-muted">
        A payment is never marked successful without verification: Stripe webhooks are checked against the signing secret with a 5-minute timestamp tolerance, and M-Pesa callbacks are matched to a pending transaction before the wallet is credited. Duplicate events are ignored.
      </p>
    </div>
  );
}
