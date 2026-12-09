import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function GET(_req: Request, { params }: RouteContext<"/r/[id]">) {
  const { id } = await params;
  const campaign = await db.campaign.findUnique({ where: { id } });
  if (!campaign || campaign.channel !== "referral" || campaign.status !== "active" || !campaign.landingPage) {
    return new NextResponse("Referral link is not active.", { status: 404 });
  }
  let utm: Record<string, string> = {};
  try {
    utm = JSON.parse(campaign.utm) as Record<string, string>;
  } catch {
    utm = {};
  }
  const target = new URL(campaign.landingPage);
  for (const [k, v] of Object.entries(utm)) if (v) target.searchParams.set(k, v);
  return NextResponse.redirect(target.toString(), 302);
}
