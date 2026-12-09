import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import PDFDocument from "pdfkit";
import { db } from "../db";

// REPORT_DIR lets platforms with ephemeral or mounted storage redirect files
// (e.g. a Heroku dyno writing to /tmp, which does not survive restarts).
const STORAGE_DIR = process.env.REPORT_DIR ?? path.join(process.cwd(), "storage", "reports");

type Line = { label: string; value: string };

async function pdf(build: (doc: PDFKit.PDFDocument) => void): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 50 });
    const chunks: Buffer[] = [];
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    build(doc);
    doc.end();
  });
}

function header(doc: PDFKit.PDFDocument, title: string, subtitle: string) {
  doc.font("Helvetica-Bold").fontSize(22).fillColor("#111B2E").text("AWAKEN TRAFFIC & SEO", { align: "left" });
  doc.moveDown(0.2);
  doc.font("Helvetica").fontSize(14).fillColor("#398BFF").text(title);
  doc.fontSize(9).fillColor("#666").text(`${subtitle} · Generated ${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC`);
  doc.moveDown(1);
}

function kv(doc: PDFKit.PDFDocument, rows: Line[]) {
  doc.fontSize(10);
  for (const row of rows) {
    doc.font("Helvetica-Bold").fillColor("#111B2E").text(`${row.label}: `, { continued: true });
    doc.font("Helvetica").fillColor("#333").text(row.value);
  }
}

function section(doc: PDFKit.PDFDocument, title: string) {
  doc.moveDown(1);
  doc.font("Helvetica-Bold").fontSize(13).fillColor("#7865F5").text(title.toUpperCase());
  doc.moveDown(0.3);
}

function bullet(doc: PDFKit.PDFDocument, text: string, color = "#333") {
  doc.font("Helvetica").fontSize(9).fillColor(color).text(`• ${text}`, { indent: 8 });
}

export async function generateReport(reportId: string): Promise<{ path: string }> {
  const report = await db.report.findUnique({
    where: { id: reportId },
    include: { organization: true, website: true },
  });
  if (!report) throw new Error("Report not found");
  await db.report.update({ where: { id: reportId }, data: { status: "generating" } });

  const since = new Date(Date.now() - 30 * 86400_000);
  const website = report.website;
  const lines: string[] = [];

  // All data is read before rendering: the PDF build callback must stay synchronous.
  const audit =
    (report.kind === "seo" || report.kind === "full") && website
      ? await db.seoAudit.findFirst({
          where: { websiteId: website.id, status: "completed" },
          orderBy: { completedAt: "desc" },
          include: { score: true, issues: { orderBy: [{ severity: "asc" }], take: 60 } },
        })
      : null;

  const campaigns =
    report.kind === "campaign" || report.kind === "full"
      ? await db.campaign.findMany({
          where: website ? { websiteId: website.id } : { organizationId: report.organizationId },
          include: { statistics: { where: { date: { gte: since } } }, budget: true },
        })
      : [];

  const traffic =
    (report.kind === "traffic" || report.kind === "full") && website
      ? await (async () => {
          const sessions = await db.trackingSession.findMany({
            where: { site: { websiteId: website.id }, startedAt: { gte: since } },
            select: { visitorId: true, pageviews: true, source: true, device: true, country: true, durationSec: true },
          });
          const siteIds = (await db.trackingSite.findMany({ where: { websiteId: website.id }, select: { id: true } })).map((t) => t.id);
          const conversions = await db.conversionEvent.count({
            where: { trackingSiteId: { in: siteIds }, createdAt: { gte: since } },
          });
          return { sessions, conversions };
        })()
      : null;

  const buffer = await pdf((doc) => {
    header(doc, `${report.kind.toUpperCase()} REPORT`, `${report.title} · ${report.organization.name}`);
    if (website) kv(doc, [{ label: "Website", value: `${website.name} — ${website.url}` }]);

    if ((report.kind === "seo" || report.kind === "full") && website) {
      section(doc, "SEO health");
      if (audit?.score) {
        kv(doc, [
          { label: "Overall", value: `${audit.score.overall}/100` },
          { label: "Technical", value: `${audit.score.technical}/100` },
          { label: "On-page", value: `${audit.score.onpage}/100` },
          { label: "Content", value: `${audit.score.content}/100` },
          { label: "Performance", value: audit.score.performance !== null ? `${audit.score.performance}/100` : "not measured" },
          { label: "Pages crawled", value: String(audit.pagesCrawled) },
          { label: "Audit date", value: audit.completedAt?.toISOString().slice(0, 10) ?? "—" },
        ]);
        lines.push(`SEO overall ${audit.score.overall}/100 with ${audit.issues.length} findings.`);
        const bySeverity: Record<string, number> = {};
        for (const i of audit.issues) bySeverity[i.severity] = (bySeverity[i.severity] ?? 0) + 1;
        doc.moveDown(0.5);
        kv(doc, [{ label: "Findings", value: `critical ${bySeverity.critical ?? 0}, high ${bySeverity.high ?? 0}, medium ${bySeverity.medium ?? 0}, low ${bySeverity.low ?? 0}` }]);
        doc.moveDown(0.5);
        for (const issue of audit.issues.slice(0, 25)) {
          bullet(doc, `[${issue.severity}] ${issue.title}${issue.pageUrl ? ` — ${issue.pageUrl}` : ""}\n${issue.detail}`);
        }
      } else {
        doc.fontSize(10).fillColor("#333").text("No completed audit yet. Run an SEO audit to populate this report.");
      }
    }

    if (report.kind === "campaign" || report.kind === "full") {
      section(doc, "Campaign performance (30 days)");
      if (campaigns.length === 0) doc.fontSize(10).fillColor("#333").text("No campaigns yet.");
      for (const c of campaigns) {
        const impressions = c.statistics.reduce((a, s) => a + s.impressions, 0);
        const clicks = c.statistics.reduce((a, s) => a + s.clicks, 0);
        const conversions = c.statistics.reduce((a, s) => a + s.conversions, 0);
        bullet(
          doc,
          `${c.name} [${c.channel}/${c.status}] — impressions ${impressions}, clicks ${clicks}, conversions ${conversions}, spend ${c.currency} ${((c.budget?.spentCents ?? 0) / 100).toFixed(2)}${c.providerCampaignId ? "" : " (not launched)"}`
        );
      }
      lines.push(`${campaigns.length} campaign(s) summarized.`);
    }

    if ((report.kind === "traffic" || report.kind === "full") && website) {
      section(doc, "Traffic (30 days)");
      if (!traffic) {
        doc.fontSize(10).text("Select a website when generating traffic reports.");
      } else {
        const { sessions, conversions } = traffic;
        const visitors = new Set(sessions.map((s) => s.visitorId)).size;
        const pageviews = sessions.reduce((a, s) => a + s.pageviews, 0);
        kv(doc, [
          { label: "Sessions", value: String(sessions.length) },
          { label: "Unique visitors", value: String(visitors) },
          { label: "Pageviews", value: String(pageviews) },
          { label: "Conversions", value: String(conversions) },
        ]);
        const countBy = (key: "source" | "device" | "country") => {
          const m = new Map<string, number>();
          for (const s of sessions) m.set(s[key] ?? "unknown", (m.get(s[key] ?? "unknown") ?? 0) + 1);
          return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
        };
        section(doc, "Top sources");
        for (const [k, v] of countBy("source")) bullet(doc, `${k}: ${v} sessions`);
        section(doc, "Devices");
        for (const [k, v] of countBy("device")) bullet(doc, `${k}: ${v} sessions`);
        section(doc, "Countries");
        for (const [k, v] of countBy("country")) bullet(doc, `${k}: ${v} sessions`);
        lines.push(`${sessions.length} sessions / ${visitors} visitors / ${conversions} conversions.`);
      }
    }

    section(doc, "About this report");
    doc
      .fontSize(8)
      .fillColor("#777")
      .text(
        "All figures in this report originate from persisted platform records: crawl results from the Awaken crawler, conversions measured by the Awaken tracker, and provider statistics synchronized from connected advertising APIs. Nothing is simulated."
      );
  });

  await fs.mkdir(STORAGE_DIR, { recursive: true });
  const filePath = path.join(STORAGE_DIR, `${reportId}.pdf`);
  await fs.writeFile(filePath, buffer);
  await db.report.update({
    where: { id: reportId },
    data: { status: "completed", filePath, data: JSON.stringify({ summary: lines }) },
  });
  return { path: filePath };
}
