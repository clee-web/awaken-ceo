"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";

export default function DeleteWebsite({ websiteId, name }: { websiteId: string; name: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function remove() {
    if (!confirm(`Delete ${name}? Campaigns, audits and tracking data for this website will be removed.`)) return;
    setBusy(true);
    const res = await fetch(`/api/websites/${websiteId}`, { method: "DELETE" });
    setBusy(false);
    if (res.ok) {
      router.push("/websites");
      router.refresh();
    } else {
      const json = (await res.json()) as { error?: string };
      alert(json.error ?? "Delete failed");
    }
  }
  return (
    <button className="btn btn-danger" onClick={remove} disabled={busy}>
      <Trash2 className="size-4" /> Delete
    </button>
  );
}
