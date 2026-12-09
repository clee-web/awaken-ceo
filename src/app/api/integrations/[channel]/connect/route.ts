import { z } from "zod";
import { db } from "@/lib/db";
import { getOrgContext } from "@/lib/auth";
import { fail, handle, ok } from "@/lib/http";
import { channelMeta, providerFromCreds, type Channel } from "@/lib/providers";
import { encrypt } from "@/lib/crypto";
import { logActivity } from "@/lib/activity";

const credsSchema = z.record(z.string().max(80), z.string().max(4000));

export async function POST(req: Request, ctxPromise: RouteContext<"/api/integrations/[channel]/connect">) {
  const { params } = ctxPromise;
  return handle(async () => {
    const ctx = await getOrgContext();
    if (!ctx) return fail("Unauthorized", 401);
    if (!["owner", "admin"].includes(ctx.role)) return fail("Only workspace admins can connect provider accounts.", 403);
    const { channel } = await params;

    const meta = channelMeta(channel);
    if (!meta) return fail("Unknown provider", 400);
    if (meta.builtin) return fail(`${meta.name} is built into Awaken and does not need credentials.`, 400);

    const raw = credsSchema.parse(await req.json());
    const creds = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, v.trim()]).filter(([, v]) => v !== ""));
    const allowed = new Set(meta.credentialFields.map((f) => f.key));
    for (const key of Object.keys(creds)) {
      if (!allowed.has(key)) return fail(`Unexpected credential field: ${key}`, 400);
    }
    for (const field of meta.credentialFields) {
      if (!creds[field.key] && field.key !== "loginCustomerId") {
        return fail(`${field.label} is required.`, 400);
      }
    }

    const adapter = providerFromCreds(channel as Channel, creds);
    const validation = await adapter.validateCredentials();
    if (!validation.ok) {
      return fail(`${meta.name} rejected the credentials: ${validation.error}`, validation.status && validation.status >= 400 && validation.status < 600 ? validation.status : 400);
    }

    const encrypted = encrypt(JSON.stringify(creds));
    const account = await db.connectedAccount.upsert({
      where: { organizationId_provider: { organizationId: ctx.organization.id, provider: channel } },
      create: {
        organizationId: ctx.organization.id,
        provider: channel,
        accountId: validation.data.id,
        accountName: validation.data.name,
        status: "connected",
        lastVerifiedAt: new Date(),
        scopes: JSON.stringify(validation.data.scopes ?? []),
      },
      update: {
        accountId: validation.data.id,
        accountName: validation.data.name,
        status: "connected",
        lastVerifiedAt: new Date(),
        lastError: null,
      },
    });
    await db.providerCredential.upsert({
      where: { connectedAccountId: account.id },
      create: { connectedAccountId: account.id, encryptedData: encrypted },
      update: { encryptedData: encrypted },
    });
    await logActivity(ctx.organization.id, ctx.user.id, "integration.connected", `${meta.name}: ${validation.data.name}`);
    return ok({ account: { id: account.id, accountName: validation.data.name, status: "connected" } });
  });
}
