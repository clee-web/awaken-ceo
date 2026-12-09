"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, Loader2, Rocket } from "lucide-react";

type ChannelOption = {
  id: string;
  name: string;
  blurb: string;
  builtin?: boolean;
  docsUrl?: string;
  status: string;
  accountName: string | null;
};

type WebsiteOption = { id: string; name: string; url: string; status: string };

const objectives = [
  { value: "visits", label: "Website visits", hint: "Send people to pages that convert visitors into customers." },
  { value: "leads", label: "Leads", hint: "Drive form fills, demo requests and enquiries." },
  { value: "sales", label: "Sales", hint: "Push product pages and checkout conversions." },
  { value: "awareness", label: "Brand awareness", hint: "Reach new audiences with your message." },
  { value: "content", label: "Content promotion", hint: "Distribute articles, guides and announcements." },
  { value: "referral", label: "Referral traffic", hint: "Earn visits through the Awaken referral network." },
  { value: "app_installs", label: "App installs", hint: "Advertise a mobile app landing page." },
] as const;

const currencies = ["USD", "EUR", "GBP", "KES", "NGN", "ZAR", "INR", "CAD", "AUD"];
const dayLabels = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const steps = ["Website", "Channel", "Objective", "Landing & UTM", "Audience", "Budget", "Creative", "Review"];

export default function CampaignWizard({ websites, channels }: { websites: WebsiteOption[]; channels: ChannelOption[] }) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [launchNow, setLaunchNow] = useState(true);

  const [websiteId, setWebsiteId] = useState(websites[0]?.id ?? "");
  const [channel, setChannel] = useState("");
  const [objective, setObjective] = useState<string>("visits");
  const [name, setName] = useState("");
  const [landingPage, setLandingPage] = useState(websites[0]?.url ?? "");
  const [utm, setUtm] = useState({ utm_source: "", utm_medium: "", utm_campaign: "" });
  const [country, setCountry] = useState("");
  const [language, setLanguage] = useState("");
  const [device, setDevice] = useState("all");
  const [interests, setInterests] = useState("");
  const [dailyBudget, setDailyBudget] = useState("20");
  const [totalBudget, setTotalBudget] = useState("300");
  const [currency, setCurrency] = useState("USD");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [days, setDays] = useState<number[]>([]);
  const [bidding, setBidding] = useState("");
  const [headlines, setHeadlines] = useState("");
  const [descriptions, setDescriptions] = useState("");
  const [primaryText, setPrimaryText] = useState("");

  const website = websites.find((w) => w.id === websiteId);
  const selectedChannel = channels.find((c) => c.id === channel);
  const isReferral = channel === "referral";

  const stepValid = useMemo(() => {
    switch (step) {
      case 0:
        return !!websiteId;
      case 1:
        return !!selectedChannel && (selectedChannel.builtin || selectedChannel.status === "connected");
      case 2:
        return !!objective && name.trim().length >= 2;
      case 3:
        return landingPage.trim().length > 3;
      case 4:
        return true;
      case 5:
        return Number(dailyBudget) > 0 && Number(totalBudget) >= Number(dailyBudget);
      case 6:
        return true;
      default:
        return true;
    }
  }, [step, websiteId, selectedChannel, objective, name, landingPage, dailyBudget, totalBudget]);

  async function submit() {
    setSubmitting(true);
    setError(null);
    const payload = {
      websiteId,
      channel,
      objective,
      name,
      landingPage,
      currency,
      dailyBudget: Number(dailyBudget),
      totalBudget: Number(totalBudget),
      startDate: startDate ? new Date(`${startDate}T00:00:00`).toISOString() : null,
      endDate: endDate ? new Date(`${endDate}T23:59:59`).toISOString() : null,
      targeting: {
        country: country || undefined,
        language: language || undefined,
        device,
        interests: interests ? interests.split(",").map((s) => s.trim()).filter(Boolean) : [],
      },
      utm: {
        utm_source: utm.utm_source || undefined,
        utm_medium: utm.utm_medium || undefined,
        utm_campaign: utm.utm_campaign || undefined,
      },
      creative: { headlines, descriptions, primaryText },
      schedule: { days, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone },
      bidding: bidding || undefined,
    };
    const res = await fetch("/api/campaigns", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = (await res.json()) as { campaign?: { id: string }; error?: string };
    if (!res.ok || !json.campaign) {
      setSubmitting(false);
      setError(json.error ?? "Could not create the campaign");
      return;
    }
    if (launchNow) {
      const launch = await fetch(`/api/campaigns/${json.campaign.id}/launch`, { method: "POST" });
      if (!launch.ok) {
        const lj = (await launch.json()) as { error?: string };
        setSubmitting(false);
        setError(lj.error ?? "Campaign saved as draft, but the provider rejected the launch.");
        router.push(`/campaigns/${json.campaign.id}`);
        return;
      }
    }
    router.push(`/campaigns/${json.campaign.id}`);
    router.refresh();
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[220px_1fr]">
      <div className="card h-fit p-3">
        <ol className="space-y-1">
          {steps.map((s, i) => (
            <li key={s}>
              <button
                type="button"
                onClick={() => (i <= step ? setStep(i) : undefined)}
                className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[12px] ${i === step ? "bg-white/5 text-ink" : i < step ? "text-muted hover:text-ink" : "text-muted/60"}`}
              >
                <span className={`flex size-5 items-center justify-center rounded-full border text-[10px] ${i < step ? "border-green/50 bg-green/10 text-green" : i === step ? "border-purple bg-purple/15 text-ink" : "border-line"}`}>
                  {i < step ? <Check className="size-3" /> : i + 1}
                </span>
                {s}
              </button>
            </li>
          ))}
        </ol>
      </div>

      <div className="card">
        <div className="card-head">
          <span className="card-title">
            {step + 1}/{steps.length} · {steps[step]}
          </span>
          {website ? <span className="text-[11px] text-muted">{website.name}</span> : null}
        </div>
        <div className="min-h-[320px] p-5">
          {step === 0 ? (
            <div>
              <p className="mb-3 text-[12px] text-muted">Choose the website this campaign sends traffic to. Landing pages and UTMs are validated against it.</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {websites.map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => {
                      setWebsiteId(w.id);
                      setLandingPage(w.url);
                    }}
                    className={`rounded-lg border p-3 text-left ${websiteId === w.id ? "border-purple bg-purple/10" : "border-line bg-surface-2 hover:border-muted/40"}`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[13px] font-medium">{w.name}</span>
                      <span className={`text-[10px] ${w.status === "verified" ? "text-green" : "text-amber"}`}>{w.status}</span>
                    </div>
                    <div className="mt-1 truncate text-[11px] text-muted">{w.url}</div>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {step === 1 ? (
            <div>
              <p className="mb-3 text-[12px] text-muted">Only connected channels can launch real campaigns. Referral is built into Awaken and measured by your tracker.</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {channels.map((c) => {
                  const connected = c.builtin || c.status === "connected";
                  return (
                    <button
                      key={c.id}
                      type="button"
                      disabled={!connected}
                      onClick={() => setChannel(c.id)}
                      className={`rounded-lg border p-3 text-left disabled:opacity-50 ${channel === c.id ? "border-purple bg-purple/10" : "border-line bg-surface-2 enabled:hover:border-muted/40"}`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[13px] font-medium">{c.name}</span>
                        <span className={`text-[10px] ${connected ? "text-green" : "text-muted"}`}>{c.builtin ? "built-in" : c.status}</span>
                      </div>
                      <div className="mt-1 text-[11px] leading-relaxed text-muted">{c.blurb}</div>
                      {!connected ? (
                        <div className="mt-1.5 text-[10px] text-amber">Not connected — connect in <Link href="/integrations" className="underline">Integrations</Link></div>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          {step === 2 ? (
            <div>
              <label className="label">Campaign name</label>
              <input className="input max-w-md" value={name} onChange={(e) => setName(e.target.value)} placeholder="Winter demo drive" autoFocus />
              <label className="label mt-4">Objective</label>
              <div className="grid gap-2 sm:grid-cols-2">
                {objectives.map((o) => (
                  <button
                    key={o.value}
                    type="button"
                    onClick={() => setObjective(o.value)}
                    className={`rounded-lg border p-3 text-left ${objective === o.value ? "border-purple bg-purple/10" : "border-line bg-surface-2 hover:border-muted/40"}`}
                  >
                    <div className="text-[13px] font-medium">{o.label}</div>
                    <div className="mt-0.5 text-[11px] text-muted">{o.hint}</div>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {step === 3 ? (
            <div className="space-y-4">
              <div>
                <label className="label">Landing page</label>
                <input className="input" value={landingPage} onChange={(e) => setLandingPage(e.target.value)} placeholder="https://example.com/offer" />
                <p className="mt-1 text-[11px] text-muted">A path like <span className="font-mono">/pricing</span> is resolved against your website URL.</p>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="label">utm_source</label>
                  <input className="input" value={utm.utm_source} onChange={(e) => setUtm({ ...utm, utm_source: e.target.value })} placeholder="auto" />
                </div>
                <div>
                  <label className="label">utm_medium</label>
                  <input className="input" value={utm.utm_medium} onChange={(e) => setUtm({ ...utm, utm_medium: e.target.value })} placeholder="auto" />
                </div>
                <div>
                  <label className="label">utm_campaign</label>
                  <input className="input" value={utm.utm_campaign} onChange={(e) => setUtm({ ...utm, utm_campaign: e.target.value })} placeholder="auto from name" />
                </div>
              </div>
              <p className="text-[11px] text-muted">UTMs are appended to the provider URL so the tracker can attribute sessions to this campaign.</p>
            </div>
          ) : null}

          {step === 4 ? (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="label">Country (ISO-2)</label>
                  <input className="input" maxLength={2} value={country} onChange={(e) => setCountry(e.target.value.toUpperCase())} placeholder="KE" />
                </div>
                <div>
                  <label className="label">Language (ISO-2)</label>
                  <input className="input" maxLength={5} value={language} onChange={(e) => setLanguage(e.target.value.toLowerCase())} placeholder="en" />
                </div>
                <div>
                  <label className="label">Device</label>
                  <select className="input" value={device} onChange={(e) => setDevice(e.target.value)}>
                    <option value="all">All devices</option>
                    <option value="mobile">Mobile</option>
                    <option value="desktop">Desktop</option>
                    <option value="tablet">Tablet</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="label">Interests (comma separated, optional)</label>
                <input className="input" value={interests} onChange={(e) => setInterests(e.target.value)} placeholder="marketing, small business" />
                <p className="mt-1 text-[11px] text-muted">Interests are sent only to providers that support audience segments.</p>
              </div>
            </div>
          ) : null}

          {step === 5 ? (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="label">Daily budget</label>
                  <input className="input" type="number" min="1" step="0.01" value={dailyBudget} onChange={(e) => setDailyBudget(e.target.value)} />
                </div>
                <div>
                  <label className="label">Total budget</label>
                  <input className="input" type="number" min="1" step="0.01" value={totalBudget} onChange={(e) => setTotalBudget(e.target.value)} />
                </div>
                <div>
                  <label className="label">Currency</label>
                  <select className="input" value={currency} onChange={(e) => setCurrency(e.target.value)}>
                    {currencies.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="label">Start date (optional)</label>
                  <input className="input" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
                </div>
                <div>
                  <label className="label">End date (optional)</label>
                  <input className="input" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
                </div>
              </div>
              <div>
                <label className="label">Run on days (optional)</label>
                <div className="flex flex-wrap gap-1.5">
                  {dayLabels.map((d, i) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDays(days.includes(i) ? days.filter((x) => x !== i) : [...days, i])}
                      className={`rounded-lg border px-2.5 py-1 text-[11px] ${days.includes(i) ? "border-purple bg-purple/10 text-ink" : "border-line text-muted hover:text-ink"}`}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="label">Bid strategy (optional, provider-specific)</label>
                <input className="input max-w-sm" value={bidding} onChange={(e) => setBidding(e.target.value)} placeholder="e.g. MAXIMIZE_CLICKS, LOWEST_COST_WITHOUT_CAP" />
              </div>
              <p className="text-[11px] text-muted">Awaken never spends beyond this budget. Providers enforce the budget you set here.</p>
            </div>
          ) : null}

          {step === 6 ? (
            <div className="space-y-4">
              {isReferral ? (
                <p className="text-[12px] text-muted">
                  Referral campaigns do not need ad copy. Launching creates a tracked referral link tagged <span className="font-mono text-cyan">referral-&lt;id&gt;</span> and measures real visits with your installed tracker.
                </p>
              ) : (
                <>
                  <div>
                    <label className="label">Headlines</label>
                    <textarea className="input h-20 py-2" value={headlines} onChange={(e) => setHeadlines(e.target.value)} placeholder="One headline per line (provider limits apply)" />
                  </div>
                  <div>
                    <label className="label">Descriptions</label>
                    <textarea className="input h-20 py-2" value={descriptions} onChange={(e) => setDescriptions(e.target.value)} placeholder="One description per line" />
                  </div>
                  <div>
                    <label className="label">Primary text / body (social & email)</label>
                    <textarea className="input h-20 py-2" value={primaryText} onChange={(e) => setPrimaryText(e.target.value)} placeholder="Primary ad text or email intro" />
                  </div>
                  <p className="text-[11px] text-muted">Copy is sent to the provider exactly as entered. Provider policy reviews apply.</p>
                </>
              )}
            </div>
          ) : null}

          {step === 7 ? (
            <div className="space-y-3 text-[12px]">
              <div className="grid gap-2 sm:grid-cols-2">
                <div className="rounded-lg border border-line bg-surface-2 p-3">
                  <div className="text-[10px] uppercase tracking-wider text-muted">Website</div>
                  <div className="mt-0.5">{website?.name}</div>
                  <div className="truncate text-[11px] text-muted">{landingPage}</div>
                </div>
                <div className="rounded-lg border border-line bg-surface-2 p-3">
                  <div className="text-[10px] uppercase tracking-wider text-muted">Channel · objective</div>
                  <div className="mt-0.5">{selectedChannel?.name} · {objective.replace(/_/g, " ")}</div>
                  <div className="text-[11px] text-muted">{name}</div>
                </div>
                <div className="rounded-lg border border-line bg-surface-2 p-3">
                  <div className="text-[10px] uppercase tracking-wider text-muted">Budget</div>
                  <div className="mt-0.5">{currency} {Number(dailyBudget).toFixed(2)}/day · {currency} {Number(totalBudget).toFixed(2)} total</div>
                  <div className="text-[11px] text-muted">
                    {country || "All countries"} · {language || "any language"} · {device}
                  </div>
                </div>
                <div className="rounded-lg border border-line bg-surface-2 p-3">
                  <div className="text-[10px] uppercase tracking-wider text-muted">Schedule</div>
                  <div className="mt-0.5">{startDate || "Start immediately"} → {endDate || "no end date"}</div>
                  <div className="text-[11px] text-muted">{days.length ? days.map((d) => dayLabels[d]).join(", ") : "Every day"}</div>
                </div>
              </div>
              <label className="mt-2 flex items-center gap-2 text-[12px]">
                <input type="checkbox" checked={launchNow} onChange={(e) => setLaunchNow(e.target.checked)} />
                Launch immediately after creation (the provider must confirm before the campaign is marked active)
              </label>
              {error ? <div className="rounded-lg border border-rose/40 bg-rose/10 px-3 py-2 text-[12px] text-rose">{error}</div> : null}
            </div>
          ) : null}
        </div>

        <div className="flex items-center justify-between border-t border-line px-5 py-3">
          <button type="button" className="btn btn-ghost" onClick={() => setStep(Math.max(0, step - 1))} disabled={step === 0 || submitting}>
            <ArrowLeft className="size-4" /> Back
          </button>
          {step < steps.length - 1 ? (
            <button type="button" className="btn btn-primary" onClick={() => setStep(step + 1)} disabled={!stepValid}>
              Continue <ArrowRight className="size-4" />
            </button>
          ) : (
            <button type="button" className="btn btn-primary" onClick={submit} disabled={submitting || !stepValid}>
              {submitting ? <Loader2 className="size-4 animate-spin" /> : <Rocket className="size-4" />}
              {launchNow ? "Create & launch" : "Save draft"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
