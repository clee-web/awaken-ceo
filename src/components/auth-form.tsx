"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, Zap } from "lucide-react";

export default function AuthForm({ mode, next }: { mode: "login" | "register"; next?: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [verifyUrl, setVerifyUrl] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const form = new FormData(e.currentTarget);
    const payload: Record<string, string> = {
      email: String(form.get("email") ?? ""),
      password: String(form.get("password") ?? ""),
    };
    if (mode === "register") {
      payload.name = String(form.get("name") ?? "");
      const org = String(form.get("organizationName") ?? "").trim();
      if (org) payload.organizationName = org;
    }
    try {
      const res = await fetch(`/api/auth/${mode}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as { error?: string; verifyUrl?: string };
      if (!res.ok) {
        setError(json.error ?? "Something went wrong.");
        setLoading(false);
        return;
      }
      if (json.verifyUrl) setVerifyUrl(json.verifyUrl);
      router.push(next && next.startsWith("/") ? next : "/dashboard");
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
      setLoading(false);
    }
  }

  return (
    <div className="grid-glow flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        <Link href="/" className="mb-8 flex items-center justify-center gap-2.5">
          <div className="flex size-10 items-center justify-center rounded-xl bg-gradient-to-br from-purple to-blue">
            <Zap className="size-5 text-white" />
          </div>
          <div className="text-left leading-tight">
            <div className="text-base font-semibold tracking-wide">AWAKEN</div>
            <div className="text-[10px] uppercase tracking-[0.22em] text-muted">Traffic &amp; SEO</div>
          </div>
        </Link>
        <div className="card p-6">
          <h1 className="text-lg font-semibold">{mode === "login" ? "Welcome back" : "Create your workspace"}</h1>
          <p className="mt-1 text-[13px] text-muted">
            {mode === "login" ? "Sign in to your growth platform." : "Free plan included. No card required."}
          </p>
          <form onSubmit={onSubmit} className="mt-5 space-y-4">
            {mode === "register" ? (
              <div>
                <label className="label" htmlFor="name">Full name</label>
                <input id="name" name="name" className="input" required minLength={2} placeholder="Jane Mwangi" autoComplete="name" />
              </div>
            ) : null}
            <div>
              <label className="label" htmlFor="email">Work email</label>
              <input id="email" name="email" type="email" className="input" required placeholder="you@company.com" autoComplete="email" />
            </div>
            <div>
              <label className="label" htmlFor="password">Password</label>
              <input
                id="password"
                name="password"
                type="password"
                className="input"
                required
                minLength={mode === "register" ? 8 : 1}
                placeholder={mode === "register" ? "At least 8 characters" : "Your password"}
                autoComplete={mode === "register" ? "new-password" : "current-password"}
              />
            </div>
            {mode === "register" ? (
              <div>
                <label className="label" htmlFor="organizationName">Workspace name <span className="text-muted/60">(optional)</span></label>
                <input id="organizationName" name="organizationName" className="input" placeholder="Acme Growth" />
              </div>
            ) : null}
            {error ? <div className="rounded-lg border border-rose/40 bg-rose/10 px-3 py-2 text-[12px] text-rose">{error}</div> : null}
            {verifyUrl ? (
              <div className="rounded-lg border border-cyan/40 bg-cyan/10 px-3 py-2 text-[12px] text-cyan">
                Dev: verify your email via <Link className="underline" href={verifyUrl}>{verifyUrl}</Link>
              </div>
            ) : null}
            <button type="submit" className="btn btn-primary w-full" disabled={loading}>
              {loading ? <Loader2 className="size-4 animate-spin" /> : null}
              {mode === "login" ? "Sign in" : "Create workspace"}
            </button>
          </form>
          <div className="mt-4 text-center text-[12px] text-muted">
            {mode === "login" ? (
              <>New to Awaken? <Link href="/register" className="text-cyan hover:underline">Create an account</Link></>
            ) : (
              <>Already have an account? <Link href="/login" className="text-cyan hover:underline">Sign in</Link></>
            )}
          </div>
          <div className="mt-3 text-center text-[11px] text-muted/70">
            By continuing you agree to the <Link href="/terms" className="hover:text-ink hover:underline">Terms</Link> and{" "}
            <Link href="/privacy" className="hover:text-ink hover:underline">Privacy policy</Link>.
          </div>
        </div>
      </div>
    </div>
  );
}
