import Link from "next/link";
import { Zap } from "lucide-react";

export default function LegalShell({ title, updated, children }: { title: string; updated: string; children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-bg">
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-5 py-4">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex size-7 items-center justify-center rounded-lg bg-gradient-to-br from-purple to-blue">
              <Zap className="size-3.5 text-white" />
            </div>
            <span className="text-[13px] font-semibold tracking-wide">AWAKEN</span>
          </Link>
          <Link href="/" className="text-[12px] text-muted hover:text-ink">Back to site</Link>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-5 py-10">
        <h1 className="text-2xl font-semibold tracking-tight text-ink">{title}</h1>
        <p className="mt-1 text-[12px] text-muted">Last updated {updated}</p>
        <div className="mt-8 space-y-6 text-[13px] leading-relaxed text-ink/90 [&_h2]:text-[15px] [&_h2]:font-semibold [&_h2]:text-ink [&_h3]:text-[13px] [&_h3]:font-semibold [&_h3]:text-ink [&_li]:ml-5 [&_li]:list-disc [&_p]:text-muted [&_strong]:text-ink">
          {children}
        </div>
      </main>
      <footer className="border-t border-line py-6">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-2 px-5 text-[12px] text-muted">
          <span>© {new Date().getFullYear()} Awaken Technology</span>
          <span className="flex gap-3">
            <Link href="/privacy" className="hover:text-ink">Privacy</Link>
            <Link href="/terms" className="hover:text-ink">Terms</Link>
          </span>
        </div>
      </footer>
    </div>
  );
}
