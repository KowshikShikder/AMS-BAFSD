import PDFDocument from "pdfkit";
import QRCode from "qrcode";
import { APPLICATION_TYPE_LABELS, STATUS_LABELS } from "@/lib/constants";

const NAVY = "#12304f";
const GOLD = "#b8892b";
const INK = "#1f2937";
const MUTED = "#6b7280";
const LINE = "#cfd6df";
const PAPER = "#f6f8fb";

const M = 40; // page margin
const W = 595.28 - M * 2; // usable width

const OTHER_LABELS = {
  group: "Group",
  studentId: "Student ID",
  reqShift: "Requested Shift",
  reqVersion: "Requested Version",
  subject: "Subject",
  requirement: "Requirement",
  reference: "Reference",
  through: "From / Through",
  remarks: "Remarks",
};

// One labelled cell inside a bordered box. Returns the height it used.
function cell(doc, label, value, x, y, w, opts = {}) {
  const val = value === undefined || value === null || value === "" ? "—" : String(value);
  const pad = 8;
  doc.font(opts.big ? "Helvetica-Bold" : "Helvetica-Bold").fontSize(opts.big ? 14 : 11);
  const textH = doc.heightOfString(val, { width: w - pad * 2 });
  const h = Math.max(opts.minH || 44, textH + 26);
  doc.roundedRect(x, y, w, h, 5).fillAndStroke(opts.fill || "#ffffff", LINE);
  doc.fillColor(MUTED).font("Helvetica").fontSize(8).text(label.toUpperCase(), x + pad, y + 7, {
    width: w - pad * 2,
    characterSpacing: 0.6,
  });
  doc
    .fillColor(INK)
    .font("Helvetica-Bold")
    .fontSize(opts.big ? 14 : 11)
    .text(val, x + pad, y + 19, { width: w - pad * 2 });
  return h;
}

// A row of equal-width cells; every cell takes the tallest height.
function row(doc, items, y, gap = 10) {
  const w = (W - gap * (items.length - 1)) / items.length;
  doc.font("Helvetica-Bold").fontSize(11);
  const heights = items.map(([, v]) => {
    const t = v === undefined || v === null || v === "" ? "—" : String(v);
    return Math.max(44, doc.heightOfString(t, { width: w - 16 }) + 26);
  });
  const h = Math.max(...heights);
  items.forEach(([label, value], i) => cell(doc, label, value, M + i * (w + gap), y, w, { minH: h }));
  return h;
}

export async function generateApplicationPDF(app, { baseUrl } = {}) {
  const base = (baseUrl || process.env.NEXT_PUBLIC_APP_URL || "").replace(/\/$/, "");
  const trackUrl = `${base}/track?id=${encodeURIComponent(app.appSl)}`;
  const qr = await QRCode.toBuffer(trackUrl, { margin: 1, width: 240, errorCorrectionLevel: "M" });

  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({ size: "A4", margin: M });
      const chunks = [];
      doc.on("data", (c) => chunks.push(c));
      doc.on("end", () => resolve(Buffer.concat(chunks)));
      doc.on("error", reject);

      // ---- Header band ----
      doc.rect(0, 0, 595.28, 92).fill(NAVY);
      doc.rect(0, 92, 595.28, 4).fill(GOLD);
      doc.fillColor("#ffffff").font("Helvetica-Bold").fontSize(21).text("Application Receipt", M, 26, { width: W, align: "center" });
      doc.font("Helvetica").fontSize(10).fillColor("#dbe5f0").text("BAF Shaheen College Dhaka", M, 55, { width: W, align: "center" });
      doc.fontSize(8.5).fillColor("#9fb4cc").text("Application Management System", M, 70, { width: W, align: "center" });

      // ---- Serial + QR ----
      let y = 116;
      const qrBox = 112;
      const leftW = W - qrBox - 14;
      doc.roundedRect(M, y, leftW, qrBox, 6).fillAndStroke(PAPER, LINE);
      doc.fillColor(MUTED).font("Helvetica").fontSize(8.5).text("SERIAL NO  (YOUR TRACKING NUMBER)", M + 16, y + 16, { characterSpacing: 0.6 });
      doc.fillColor(NAVY).font("Helvetica-Bold").fontSize(34).text(String(app.appSl), M + 16, y + 32, { width: leftW - 32 });
      doc.fillColor(INK).font("Helvetica").fontSize(10);
      doc.text(`Type:  ${APPLICATION_TYPE_LABELS[app.type] || app.type}`, M + 16, y + 74);
      doc.text(
        `Submitted:  ${new Date(app.createdAt).toLocaleString("en-GB", { timeZone: "Asia/Dhaka", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true })}`,
        M + 16,
        y + 89
      );
      // QR
      const qx = M + leftW + 14;
      doc.roundedRect(qx, y, qrBox, qrBox, 6).fillAndStroke("#ffffff", LINE);
      doc.image(qr, qx + 12, y + 8, { width: qrBox - 24 });
      doc.fillColor(MUTED).font("Helvetica").fontSize(7.5).text("Scan to track status", qx, y + qrBox - 16, { width: qrBox, align: "center" });

      // ---- Status chip ----
      y += qrBox + 16;
      const statusText = STATUS_LABELS[app.status] || app.status;
      doc.roundedRect(M, y, W, 30, 5).fillAndStroke("#eef4fb", LINE);
      doc.fillColor(MUTED).font("Helvetica").fontSize(9).text("CURRENT STATUS", M + 12, y + 11, { characterSpacing: 0.6 });
      doc.fillColor(NAVY).font("Helvetica-Bold").fontSize(13).text(statusText, M + 12, y + 8, { width: W - 24, align: "right" });
      y += 30 + 18;

      // ---- Section: Class details ----
      const section = (title) => {
        doc.fillColor(GOLD).font("Helvetica-Bold").fontSize(9.5).text(title.toUpperCase(), M, y, { characterSpacing: 1 });
        doc.moveTo(M, y + 14).lineTo(M + W, y + 14).lineWidth(0.8).strokeColor(GOLD).stroke();
        y += 22;
      };

      section("Admission details");
      y += row(doc, [["Version", app.version], ["Shift", app.shift]], y) + 10;
      y += row(doc, [["Class", app.class], ["Category", app.category]], y) + 18;

      section("Applicant");
      y += row(doc, [["Name", app.name]], y) + 10;
      y += row(doc, [["Guardian Name", app.guardianName], ["Mobile", app.phone]], y) + 18;

      // ---- Other filled-in details (2 per row) ----
      const others = Object.keys(OTHER_LABELS).filter((k) => app[k]);
      if (others.length) {
        section("Other information");
        for (let i = 0; i < others.length; i += 2) {
          const pair = others.slice(i, i + 2).map((k) => [OTHER_LABELS[k], app[k]]);
          y += row(doc, pair.length === 1 ? pair : pair, y) + 10;
        }
        y += 8;
      }

      // ---- Footer ----
      const fy = 842 - 70;
      doc.moveTo(M, fy).lineTo(M + W, fy).lineWidth(0.6).strokeColor(LINE).stroke();
      doc.fillColor(MUTED).font("Helvetica").fontSize(8.5).text(
        "System-generated document. Scan the QR code, or use the Serial No with your mobile number on the Public Tracking page, to check live status.",
        M,
        fy + 10,
        { width: W, align: "center" }
      );

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}
