import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getOrgContext } from "@/lib/auth";
import { gscConfigured, gscAuthUrl, buildState } from "@/lib/integrations/gsc";
import { appUrl as appUrlFromEnv } from "@/lib/app-url";

export async function GET(req: Request) {
  const ctx = await getOrgContext();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const url = new URL(req.url);
  const websiteId = url.searchParams.get("websiteId") ?? "";
  const website = await db.website.findFirst({ where: { id: websiteId, organizationId: ctx.organization.id } });
  if (!website) return NextResponse.json({ error: "Website not found" }, { status: 404 });
  if (!gscConfigured()) {
    return NextResponse.json(
      { error: "Google OAuth is not configured. Set GOOGLE_OAUTH_CLIENT_ID and GOOGLE_OAUTH_CLIENT_SECRET, and add /api/integrations/google/callback as an authorized redirect URI." },
      { status: 400 }
    );
  }
  const redirectUri = `${appUrlFromEnv()}/api/integrations/google/callback`;
  const state = buildState({ websiteId, organizationId: ctx.organization.id, ts: Date.now() });
  return NextResponse.redirect(gscAuthUrl(redirectUri, state));
}
