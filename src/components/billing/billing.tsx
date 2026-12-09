"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CreditCard, Loader2, Smartphone } from "lucide-react";

export function PlanCheckout({ planCode, label, disabled }: { planCode: string; label: string; disabled?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function checkout() {
    setBusy(true);
    setError(null);
    const res = await fetch("/api/billing/checkout", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ planCode }),
    });
    const json = (await res.json()) as { url?: string; error?: string };
    if (!res.ok || !json.url) {
      setBusy(false);
      return setError(json.error ?? "Checkout failed");
    }
    window.location.href = json.url;
  }

  return (
    <div>
      <button className="btn btn-primary w-full" onClick={checkout} disabled={busy || disabled}>
        {busy ? <Loader2 className="size-4 animate-spin" /> : <CreditCard className="size-4" />} {label}
      </button>
      {error ? <div className="mt-1.5 text-[10px] text-rose">{error}</div> : null}
    </div>
  );
}

export function TopUpForm({ mpesaEnabled, stripeEnabled }: { mpesaEnabled: boolean; stripeEnabled: boolean }) {
  const router = useRouter();
  const [provider, setProvider] = useState<"stripe" | "mpesa">(stripeEnabled ? "stripe" : "mpesa");
  const [amount, setAmount] = useState(provider === "mpesa" ? "500" : "50");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);

  async function pollStatus(checkoutRequestId: string) {
    for (let attempt = 1; attempt <= 20; attempt++) {
      await new Promise((r) => setTimeout(r, attempt === 1 ? 4000 : 6000));
      try {
        const res = await fetch("/api/billing/mpesa/status", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ checkoutRequestId }),
        });
        const json = (await res.json()) as { status?: string; message?: string; error?: string };
        if (json.status === "succeeded") {
          setPendingId(null);
          setError(null);
          setMessage(json.message ?? "Payment confirmed — wallet credited.");
          router.refresh();
          return;
        }
        if (json.status === "failed") {
          setPendingId(null);
          setMessage(null);
          setError(json.message ?? "The payment was not completed.");
          return;
        }
        setMessage(json.message ?? "Waiting for Safaricom to confirm the payment…");
      } catch {
        // Network hiccup — keep polling.
      }
    }
    setMessage("Still waiting for Safaricom. Use “Check payment status” in a minute.");
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    setPendingId(null);
    const res = await fetch("/api/billing/topup", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ provider, amount: Number(amount), phone: phone || undefined }),
    });
    const json = (await res.json()) as { url?: string; message?: string; error?: string; checkoutRequestId?: string };
    setBusy(false);
    if (!res.ok) return setError(json.error ?? "Top-up failed");
    if (json.url) {
      window.location.href = json.url;
      return;
    }
    setMessage(json.message ?? "Check your phone to complete the payment.");
    if (json.checkoutRequestId) {
      setPendingId(json.checkoutRequestId);
      void pollStatus(json.checkoutRequestId);
    }
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="flex gap-1.5">
        <button
          type="button"
          onClick={() => {
            setProvider("stripe");
            setAmount("50");
          }}
          disabled={!stripeEnabled}
          className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-2 py-1.5 text-[11px] disabled:opacity-40 ${provider === "stripe" ? "border-purple bg-purple/10" : "border-line text-muted"}`}
        >
          <CreditCard className="size-3.5" /> Card (Stripe)
        </button>
        <button
          type="button"
          onClick={() => {
            setProvider("mpesa");
            setAmount("500");
          }}
          disabled={!mpesaEnabled}
          className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-2 py-1.5 text-[11px] disabled:opacity-40 ${provider === "mpesa" ? "border-purple bg-purple/10" : "border-line text-muted"}`}
        >
          <Smartphone className="size-3.5" /> M-Pesa
        </button>
      </div>
      <div>
        <label className="label">Amount ({provider === "mpesa" ? "KES" : "USD"})</label>
        <input className="input h-8 text-[12px]" type="number" min={provider === "mpesa" ? 10 : 5} step={provider === "mpesa" ? 1 : 0.01} value={amount} onChange={(e) => setAmount(e.target.value)} required />
      </div>
      {provider === "mpesa" ? (
        <div>
          <label className="label">M-Pesa phone</label>
          <input className="input h-8 text-[12px]" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="2547XXXXXXXX" required />
        </div>
      ) : null}
      <button className="btn btn-blue h-8 w-full text-[12px]" type="submit" disabled={busy || (provider === "stripe" ? !stripeEnabled : !mpesaEnabled)}>
        {busy ? <Loader2 className="size-3.5 animate-spin" /> : null} Top up
      </button>
      {message ? <div className="rounded-lg border border-cyan/40 bg-cyan/10 px-2.5 py-2 text-[10px] text-cyan">{message}</div> : null}
      {error ? <div className="rounded-lg border border-rose/40 bg-rose/10 px-2.5 py-2 text-[10px] text-rose">{error}</div> : null}
      {pendingId && !busy ? (
        <button
          type="button"
          className="btn btn-ghost h-8 w-full text-[12px]"
          onClick={() => {
            setError(null);
            void pollStatus(pendingId);
          }}
        >
          Check payment status
        </button>
      ) : null}
      <p className="text-[10px] leading-relaxed text-muted">Funds are credited only after Safaricom confirms. If the callback is delayed, we verify the payment directly with Daraja&apos;s STK query before crediting.</p>
    </form>
  );
}
