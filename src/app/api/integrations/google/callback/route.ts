import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verifyState, exchangeGoogleCode, listGscSites, matchGscProperty, storeGscIntegration } from "@/lib/integrations/gsc";
import { appUrl as appUrlFromEnv } from "@/lib/app-url";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const appUrl = appUrlFromEnv();
  const error = url.searchParams.get("error");
  const state = url.searchParams.get("state");
  if (error) return NextResponse.redirect(`${appUrl}/integrations?google=denied`);
  if (!state) return NextResponse.redirect(`${appUrl}/integrations?google=invalid_state`);
  const info = verifyState(state);
  if (!info) return NextResponse.redirect(`${appUrl}/integrations?google=invalid_state`);
  const website = await db.website.findFirst({ where: { id: info.websiteId, organizationId: info.organizationId } });
  if (!website) return NextResponse.redirect(`${appUrl}/integrations?google=unknown_site`);
  const code = url.searchParams.get("code");
  if (!code) return NextResponse.redirect(`${appUrl}/websites/${website.id}?gsc=error`);
  try {
    const redirectUri = `${appUrl}/api/integrations/google/callback`;
    const { refreshToken, accessToken } = await exchangeGoogleCode(code, redirectUri);
    const sites = await listGscSites(accessToken);
    const property = matchGscProperty(sites, website.url);
    if (!property) {
      return NextResponse.redirect(`${appUrl}/websites/${website.id}?gsc=no_property`);
    }
    await storeGscIntegration(website.id, refreshToken, property);
    return NextResponse.redirect(`${appUrl}/websites/${website.id}?gsc=connected`);
  } catch (err) {
    console.error("[gsc callback]", err);
    return NextResponse.redirect(`${appUrl}/websites/${website.id}?gsc=error`);
  }
}
