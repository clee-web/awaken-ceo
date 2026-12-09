"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { Bell, ChevronsUpDown, LogOut, UserRound } from "lucide-react";

type Org = { id: string; name: string; role: string };

export default function Topbar({
  user,
  organizations,
  activeOrgId,
  planName,
  unread,
}: {
  user: { name: string; email: string };
  organizations: Org[];
  activeOrgId: string;
  planName: string;
  unread: number;
}) {
  const router = useRouter();

  async function switchOrg(id: string) {
    await fetch("/api/org/switch", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ organizationId: id }) });
    router.refresh();
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-line bg-bg/85 px-5 backdrop-blur">
      <div className="flex items-center gap-3">
        <div className="relative">
          <select
            value={activeOrgId}
            onChange={(e) => switchOrg(e.target.value)}
            className="h-9 appearance-none rounded-lg border border-line bg-surface pl-3 pr-9 text-[13px] font-medium text-ink outline-none hover:border-muted/50"
            aria-label="Workspace"
          >
            {organizations.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name} ({o.role})
              </option>
            ))}
          </select>
          <ChevronsUpDown className="pointer-events-none absolute right-2.5 top-2.5 size-4 text-muted" />
        </div>
        <span className="badge border-purple/40 bg-purple/10 text-purple">{planName} plan</span>
      </div>
      <div className="flex items-center gap-2">
        <Link href="/notifications" className="btn btn-ghost relative size-9 px-0" aria-label="Notifications">
          <Bell className="size-4" />
          {unread > 0 ? (
            <span className="absolute -right-0.5 -top-0.5 flex size-4 items-center justify-center rounded-full bg-rose text-[9px] font-bold text-white">
              {unread > 9 ? "9+" : unread}
            </span>
          ) : null}
        </Link>
        <div className="hidden items-center gap-2 rounded-lg border border-line bg-surface px-2.5 py-1.5 sm:flex">
          <UserRound className="size-4 text-muted" />
          <div className="leading-tight">
            <div className="text-[12px] font-medium">{user.name}</div>
            <div className="text-[10px] text-muted">{user.email}</div>
          </div>
        </div>
        <button onClick={logout} className="btn btn-ghost size-9 px-0" aria-label="Sign out" title="Sign out">
          <LogOut className="size-4" />
        </button>
      </div>
    </header>
  );
}
