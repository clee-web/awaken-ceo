"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";

export default function VerifyEmail() {
  const params = useSearchParams();
  const token = params.get("token");
  const [state, setState] = useState<"loading" | "ok" | "error">("loading");
  const [message, setMessage] = useState("Verifying your email…");

  useEffect(() => {
    if (!token) {
      setState("error");
      setMessage("Missing verification token.");
      return;
    }
    fetch("/api/auth/verify", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token }),
    })
      .then(async (res) => {
        const json = (await res.json()) as { error?: string };
        if (res.ok) {
          setState("ok");
          setMessage("Email verified. You can now use your workspace.");
        } else {
          setState("error");
          setMessage(json.error ?? "Verification failed.");
        }
      })
      .catch(() => {
        setState("error");
        setMessage("Network error while verifying.");
      });
  }, [token]);

  return (
    <div className="grid-glow flex min-h-screen items-center justify-center px-4">
      <div className="card w-full max-w-sm p-8 text-center">
        {state === "loading" ? <Loader2 className="mx-auto size-8 animate-spin text-blue" /> : null}
        {state === "ok" ? <CheckCircle2 className="mx-auto size-8 text-green" /> : null}
        {state === "error" ? <XCircle className="mx-auto size-8 text-rose" /> : null}
        <p className="mt-4 text-sm text-ink">{message}</p>
        <Link href="/dashboard" className="btn btn-primary mt-5 w-full">Continue to dashboard</Link>
      </div>
    </div>
  );
}
