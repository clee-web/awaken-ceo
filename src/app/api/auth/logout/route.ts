import { cookies } from "next/headers";
import { destroySession, SESSION_COOKIE } from "@/lib/auth-core";
import { handle, ok } from "@/lib/http";

export async function POST() {
  return handle(async () => {
    const store = await cookies();
    const token = store.get(SESSION_COOKIE)?.value;
    if (token) await destroySession(token);
    store.delete(SESSION_COOKIE);
    store.delete("awaken_org");
    return ok({ ok: true });
  });
}
