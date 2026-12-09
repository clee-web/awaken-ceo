import type { ReactNode } from "react";
import { tone } from "@/lib/format";

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-ink">{title}</h1>
        {subtitle ? <p className="mt-1 max-w-2xl text-[13px] text-muted">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`card ${className}`}>{children}</div>;
}

export function Badge({ status, label }: { status: string; label?: string }) {
  return (
    <span className={`badge ${tone(status)}`}>
      <span className="size-1.5 rounded-full bg-current" />
      {label ?? status.replace(/_/g, " ")}
    </span>
  );
}

export function Stat({ label, value, hint, accent = "text-ink" }: { label: string; value: ReactNode; hint?: ReactNode; accent?: string }) {
  return (
    <div className="card px-5 py-4">
      <div className="text-[11px] font-medium uppercase tracking-wider text-muted">{label}</div>
      <div className={`mt-2 text-2xl font-semibold tracking-tight ${accent}`}>{value}</div>
      {hint ? <div className="mt-1 text-[12px] text-muted">{hint}</div> : null}
    </div>
  );
}

export function Empty({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <div className="card flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
      <div className="text-sm font-medium text-ink">{title}</div>
      <p className="max-w-md text-[13px] text-muted">{body}</p>
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

export function ScoreRing({ value, size = 128, label, sub }: { value: number | null; size?: number; label?: string; sub?: string }) {
  const stroke = 10;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const safe = value ?? 0;
  const offset = circumference - (safe / 100) * circumference;
  const color = safe >= 80 ? "#22C98A" : safe >= 60 ? "#F5B65C" : "#F26D8D";
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="#202D43" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={value === null ? "#202D43" : color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={value === null ? circumference : offset}
        />
      </svg>
      <div className="absolute flex flex-col items-center">
        <span className="text-3xl font-semibold text-ink">{value === null ? "—" : value}</span>
        {label ? <span className="text-[10px] uppercase tracking-wider text-muted">{label}</span> : null}
        {sub ? <span className="mt-0.5 text-[10px] text-muted">{sub}</span> : null}
      </div>
    </div>
  );
}

export function ScoreBar({ label, value }: { label: string; value: number | null }) {
  const color = value === null ? "#202D43" : value >= 80 ? "#22C98A" : value >= 60 ? "#F5B65C" : "#F26D8D";
  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-[12px]">
        <span className="text-muted">{label}</span>
        <span className="font-medium text-ink">{value === null ? "not measured" : `${value}/100`}</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-line">
        <div className="h-full rounded-full" style={{ width: `${value ?? 0}%`, background: color }} />
      </div>
    </div>
  );
}

export function Divider() {
  return <div className="h-px w-full bg-line" />;
}

export function Mono({ children }: { children: ReactNode }) {
  return <code className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[11px] text-cyan">{children}</code>;
}
