"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Trash2, UserPlus } from "lucide-react";
import { Badge } from "@/components/ui";

type Member = { id: string; userId: string; name: string; email: string; role: string; createdAt: string };

export default function TeamManager({
  members,
  actorRole,
  actorId,
  canManage,
  limit,
}: {
  members: Member[];
  actorRole: string;
  actorId: string;
  canManage: boolean;
  limit: number;
}) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function add(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setAdding(true);
    setError(null);
    const form = new FormData(e.currentTarget);
    const res = await fetch("/api/settings/members", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: String(form.get("email") ?? ""), role: String(form.get("role") ?? "member") }),
    });
    const json = (await res.json()) as { error?: string };
    setAdding(false);
    if (!res.ok) return setError(json.error ?? "Could not add member");
    setNotice("Member added.");
    router.refresh();
  }

  async function changeRole(id: string, role: string) {
    setBusyId(id);
    setError(null);
    const res = await fetch(`/api/settings/members/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ role }),
    });
    const json = (await res.json()) as { error?: string };
    setBusyId(null);
    if (!res.ok) return setError(json.error ?? "Could not change role");
    router.refresh();
  }

  async function remove(member: Member) {
    if (!confirm(`Remove ${member.email} from this workspace? They will lose access immediately.`)) return;
    setBusyId(member.id);
    setError(null);
    const res = await fetch(`/api/settings/members/${member.id}`, { method: "DELETE" });
    const json = (await res.json()) as { error?: string };
    setBusyId(null);
    if (!res.ok) return setError(json.error ?? "Could not remove member");
    router.refresh();
  }

  const roleOptions = actorRole === "owner" ? ["admin", "member", "client"] : ["member", "client"];

  return (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-lg border border-line">
        <table className="w-full text-left text-[12px]">
          <thead className="bg-surface-2 text-[11px] uppercase tracking-wider text-muted">
            <tr>
              <th className="px-4 py-2.5 font-medium">Member</th>
              <th className="px-4 py-2.5 font-medium">Role</th>
              {canManage ? <th className="px-4 py-2.5 text-right font-medium">Actions</th> : null}
            </tr>
          </thead>
          <tbody>
            {members.map((m) => {
              const isOwner = m.role === "owner";
              const isSelf = m.userId === actorId;
              const blocked = isOwner || isSelf || (m.role === "admin" && actorRole !== "owner");
              return (
                <tr key={m.id} className="border-t border-line">
                  <td className="px-4 py-3">
                    <div className="font-medium text-ink">
                      {m.name} {isSelf ? <span className="text-[10px] text-muted">(you)</span> : null}
                    </div>
                    <div className="text-[11px] text-muted">{m.email}</div>
                  </td>
                  <td className="px-4 py-3">
                    {isOwner || blocked ? (
                      <Badge status={m.role} />
                    ) : (
                      <select
                        className="input h-7 w-28 text-[11px]"
                        value={m.role}
                        disabled={busyId === m.id}
                        onChange={(e) => changeRole(m.id, e.target.value)}
                      >
                        {roleOptions.map((r) => (
                          <option key={r} value={r}>{r}</option>
                        ))}
                      </select>
                    )}
                  </td>
                  {canManage ? (
                    <td className="px-4 py-3 text-right">
                      {blocked ? (
                        <span className="text-[11px] text-muted">{isSelf ? "—" : "owner-managed"}</span>
                      ) : (
                        <button className="btn-ghost h-7 px-2 text-rose" disabled={busyId === m.id} onClick={() => remove(m)} title="Remove member">
                          {busyId === m.id ? <Loader2 className="size-3.5 animate-spin" /> : <Trash2 className="size-3.5" />}
                        </button>
                      )}
                    </td>
                  ) : null}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {error ? <p className="text-[12px] text-rose">{error}</p> : null}
      {notice ? <p className="text-[12px] text-green">{notice}</p> : null}

      {canManage ? (
        <form onSubmit={add} className="flex flex-wrap items-end gap-2">
          <div className="min-w-52 flex-1">
            <label className="label" htmlFor="member-email">Add an existing Awaken user</label>
            <input id="member-email" name="email" type="email" className="input" placeholder="teammate@company.com" required />
          </div>
          <div>
            <label className="label" htmlFor="member-role">Role</label>
            <select id="member-role" name="role" className="input h-9" defaultValue="member">
              <option value="member">member</option>
              <option value="client">client</option>
              {actorRole === "owner" ? <option value="admin">admin</option> : null}
            </select>
          </div>
          <button className="btn-blue h-9" disabled={adding || members.length >= limit}>
            {adding ? <Loader2 className="size-3.5 animate-spin" /> : <UserPlus className="size-3.5" />} Add member
          </button>
        </form>
      ) : null}
      <p className="text-[11px] text-muted">
        {members.length} of {limit} seats used on your current plan. Members must register an Awaken account first — we do not send invitations on your behalf.
      </p>
    </div>
  );
}
