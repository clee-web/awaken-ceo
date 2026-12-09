import { db } from "@/lib/db";
import { getOrgContext } from "@/lib/auth";
import { fail, handle, ok } from "@/lib/http";
import { safeFetchHtml } from "@/lib/net/ssrf";
import { logActivity } from "@/lib/activity";

export async function POST(_req: Request, { params }: RouteContext<"/api/websites/[id]/verify">) {
  return handle(async () => {
    const ctx = await getOrgContext();
    if (!ctx) return fail("Unauthorized", 401);
    const { id } = await params;
    const website = await db.website.findFirst({
      where: { id, organizationId: ctx.organization.id },
      include: { verifications: { orderBy: { createdAt: "desc" } } },
    });
    if (!website) return fail("Website not found", 404);
    const verification = website.verifications[0];
    if (!verification) return fail("No verification challenge exists for this website.", 400);

    const checks: { method: string; ok: boolean; detail: string }[] = [];
    let homepage = "";
    try {
      const res = await safeFetchHtml(website.url, { timeoutMs: 12_000 });
      homepage = res.body;
      checks.push({ method: "reachability", ok: res.status === 200, detail: `Homepage responded with HTTP ${res.status}.` });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Fetch failed";
      await db.websiteVerification.update({
        where: { id: verification.id },
        data: { status: "failed", checkedAt: new Date(), detail: message },
      });
      return fail(`Could not reach ${website.url}: ${message}`, 422);
    }

    const metaOk = homepage.includes(`awaken-site-verification" content="${verification.token}`) ||
      homepage.includes(`awaken-site-verification" content='${verification.token}`) ||
      (homepage.includes("awaken-site-verification") && homepage.includes(verification.token));
    checks.push({
      method: "meta_tag",
      ok: metaOk,
      detail: metaOk
        ? "Verification meta tag found on the homepage."
        : `Add <meta name="awaken-site-verification" content="${verification.token}"> inside <head> and re-check.`,
    });

    let fileOk = false;
    try {
      const file = await safeFetchHtml(new URL(`/.well-known/awaken-verification-${verification.token}.txt`, website.url).toString(), { timeoutMs: 8000, maxBytes: 10_000 });
      fileOk = file.status === 200 && file.body.trim().startsWith(verification.token);
    } catch {
      fileOk = false;
    }
    checks.push({
      method: "html_file",
      ok: fileOk,
      detail: fileOk
        ? "Verification file found."
        : `Alternatively upload /.well-known/awaken-verification-${verification.token}.txt containing ${verification.token}.`,
    });

    const verified = metaOk || fileOk;
    await db.websiteVerification.update({
      where: { id: verification.id },
      data: {
        status: verified ? "verified" : "failed",
        checkedAt: new Date(),
        detail: checks.map((c) => `${c.ok ? "✓" : "✗"} ${c.detail}`).join("\n"),
      },
    });
    if (verified) {
      await db.website.update({ where: { id: website.id }, data: { status: "verified", verifiedAt: new Date() } });
      await logActivity(ctx.organization.id, ctx.user.id, "website.verified", website.name);
    }
    return ok({ verified, checks, token: verification.token });
  });
}
