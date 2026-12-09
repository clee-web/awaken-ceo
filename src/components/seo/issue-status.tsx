"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

const options = [
  { value: "open", label: "Open" },
  { value: "in_progress", label: "In progress" },
  { value: "resolved", label: "Resolved" },
  { value: "ignored", label: "Ignored" },
];

export default function IssueStatus({ auditId, issueId, status }: { auditId: string; issueId: string; status: string }) {
  const router = useRouter();
  const [value, setValue] = useState(status);
  const [busy, setBusy] = useState(false);

  async function update(next: string) {
    setBusy(true);
    setValue(next);
    const res = await fetch(`/api/audits/${auditId}/issues/${issueId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ status: next }),
    });
    setBusy(false);
    if (!res.ok) setValue(status);
    else router.refresh();
  }

  return (
    <select className="input h-7 w-28 px-1.5 py-0 text-[11px]" value={value} disabled={busy} onChange={(e) => update(e.target.value)}>
      {options.map((o) => (
        <option key={o.value} value={o.value}>{o.label}</option>
      ))}
    </select>
  );
}
