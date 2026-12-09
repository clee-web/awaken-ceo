"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCheck, Loader2 } from "lucide-react";

export default function MarkAllRead({ unread }: { unread: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function markAll() {
    setBusy(true);
    await fetch("/api/notifications/read", { method: "POST" });
    setBusy(false);
    router.refresh();
  }

  return (
    <button className="btn-ghost h-8" onClick={markAll} disabled={busy || unread === 0}>
      {busy ? <Loader2 className="size-3.5 animate-spin" /> : <CheckCheck className="size-3.5" />} Mark all as read
    </button>
  );
}
