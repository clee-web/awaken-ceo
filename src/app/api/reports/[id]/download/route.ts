import fs from "node:fs/promises";
import path from "node:path";
import { db } from "@/lib/db";
import { getOrgContext } from "@/lib/auth";
import { fail } from "@/lib/http";

const STORAGE_DIR = process.env.REPORT_DIR ?? path.join(process.cwd(), "storage", "reports");

export async function GET(_req: Request, ctxPromise: RouteContext<"/api/reports/[id]/download">) {
  const { params } = ctxPromise;
  const ctx = await getOrgContext();
  if (!ctx) return fail("Unauthorized", 401);
  const { id } = await params;
  const report = await db.report.findFirst({ where: { id, organizationId: ctx.organization.id } });
  if (!report) return fail("Report not found", 404);
  if (report.status !== "completed" || !report.filePath) return fail("This report is not ready yet.", 409);

  const resolved = path.resolve(report.filePath);
  if (!resolved.startsWith(path.resolve(STORAGE_DIR) + path.sep)) return fail("Invalid report path", 500);
  let buffer: Buffer;
  try {
    buffer = await fs.readFile(resolved);
  } catch {
    return fail("Report file is missing. Generate it again.", 410);
  }
  return new Response(new Uint8Array(buffer), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `attachment; filename="${report.kind}-report-${report.id.slice(0, 8)}.pdf"`,
      "content-length": String(buffer.byteLength),
    },
  });
}
