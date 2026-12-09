export function money(cents: number | null | undefined, currency = "USD"): string {
  if (cents === null || cents === undefined) return "—";
  const amount = cents / 100;
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 2 }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

export function num(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return new Intl.NumberFormat("en-US").format(value);
}

export function pct(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined) return "—";
  return `${value.toFixed(digits)}%`;
}

export function shortDate(date: Date | string | null | undefined): string {
  if (!date) return "—";
  const d = typeof date === "string" ? new Date(date) : date;
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

export function dateTime(date: Date | string | null | undefined): string {
  if (!date) return "—";
  const d = typeof date === "string" ? new Date(date) : date;
  return d.toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

export function timeAgo(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  const diff = Date.now() - d.getTime();
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return shortDate(d);
}

export const statusTone: Record<string, string> = {
  active: "border-green/40 bg-green/10 text-green",
  connected: "border-green/40 bg-green/10 text-green",
  completed: "border-green/40 bg-green/10 text-green",
  verified: "border-green/40 bg-green/10 text-green",
  paid: "border-green/40 bg-green/10 text-green",
  succeeded: "border-green/40 bg-green/10 text-green",
  resolved: "border-green/40 bg-green/10 text-green",
  draft: "border-line bg-white/5 text-muted",
  pending: "border-amber/40 bg-amber/10 text-amber",
  pending_review: "border-amber/40 bg-amber/10 text-amber",
  queued: "border-amber/40 bg-amber/10 text-amber",
  running: "border-blue/40 bg-blue/10 text-blue",
  crawling: "border-blue/40 bg-blue/10 text-blue",
  analyzing: "border-blue/40 bg-blue/10 text-blue",
  creating: "border-blue/40 bg-blue/10 text-blue",
  generating: "border-blue/40 bg-blue/10 text-blue",
  scheduled: "border-cyan/40 bg-cyan/10 text-cyan",
  in_progress: "border-blue/40 bg-blue/10 text-blue",
  open: "border-amber/40 bg-amber/10 text-amber",
  paused: "border-amber/40 bg-amber/10 text-amber",
  failed: "border-rose/40 bg-rose/10 text-rose",
  error: "border-rose/40 bg-rose/10 text-rose",
  dead: "border-rose/40 bg-rose/10 text-rose",
  rejected: "border-rose/40 bg-rose/10 text-rose",
  canceled: "border-rose/40 bg-rose/10 text-rose",
  past_due: "border-rose/40 bg-rose/10 text-rose",
  ignored: "border-line bg-white/5 text-muted",
  archived: "border-line bg-white/5 text-muted",
  disconnected: "border-line bg-white/5 text-muted",
};

export function tone(status: string): string {
  return statusTone[status] ?? "border-line bg-white/5 text-muted";
}

export function severityTone(severity: string): string {
  switch (severity) {
    case "critical":
      return "text-rose";
    case "high":
      return "text-amber";
    case "medium":
      return "text-cyan";
    default:
      return "text-muted";
  }
}

export function healthLabel(score: number | null | undefined): { label: string; tone: string } {
  if (score === null || score === undefined) return { label: "No audit", tone: "text-muted" };
  if (score >= 80) return { label: "Healthy", tone: "text-green" };
  if (score >= 60) return { label: "Needs work", tone: "text-amber" };
  return { label: "At risk", tone: "text-rose" };
}
