"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { Loader2 } from "lucide-react";

export default function DashboardFilters({ websites, activeWebsite }: { websites: { id: string; name: string }[]; activeWebsite: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const [pending, start] = useTransition();

  function update(key: string, value: string) {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    start(() => router.push(`/dashboard?${next.toString()}`));
  }

  return (
    <div className="flex items-center gap-2">
      {pending ? <Loader2 className="size-4 animate-spin text-muted" /> : null}
      <select className="input w-44" value={activeWebsite} onChange={(e) => update("website", e.target.value)} aria-label="Website">
        <option value="">All websites</option>
        {websites.map((w) => (
          <option key={w.id} value={w.id}>
            {w.name}
          </option>
        ))}
      </select>
      <select className="input w-32" value={params.get("range") ?? "30"} onChange={(e) => update("range", e.target.value)} aria-label="Date range">
        <option value="7">Last 7 days</option>
        <option value="30">Last 30 days</option>
        <option value="90">Last 90 days</option>
      </select>
    </div>
  );
}
