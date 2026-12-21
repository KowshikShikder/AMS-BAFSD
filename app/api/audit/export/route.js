import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import dbConnect from "@/lib/dbConnect";
import AuditLog from "@/models/AuditLog";
import { getAuthFromRequest } from "@/lib/auth";
import { canViewAll } from "@/lib/constants";
import { AUDIT_ACTIONS, fieldLabel, formatWhen } from "@/lib/fieldLabels";
import { buildAuditFilter } from "@/lib/auditFilter";

// GET /api/audit/export?format=xlsx|csv&...same filters (PROTECTED)
export async function GET(req) {
  try {
    const auth = await getAuthFromRequest(req);
    if (!auth) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    if (!canViewAll(auth.role)) return NextResponse.json({ error: "Not authorized" }, { status: 403 });
    const { searchParams } = new URL(req.url);
    await dbConnect();
    const logs = await AuditLog.find(buildAuditFilter(searchParams)).sort({ createdAt: -1 }).limit(20000).lean();

    const header = ["When", "User", "Action", "Serial No", "Field", "Old value", "New value"];
    const rows = [];
    for (const l of logs) {
      const when = formatWhen(l.createdAt);
      const act = AUDIT_ACTIONS[l.action] || l.action;
      for (const c of l.changes || []) {
        rows.push([when, l.userName || "", act, l.appSl || "", fieldLabel(c.field), c.from || "", c.to || ""]);
      }
    }

    if (searchParams.get("format") === "csv") {
      const esc = (v) => `"${String(v).replace(/"/g, '""')}"`;
      const csv = "\uFEFF" + [header, ...rows].map((r) => r.map(esc).join(",")).join("\r\n");
      return new NextResponse(csv, {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="recent-changes.csv"',
        },
      });
    }

    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Recent changes");
    ws.addRow(header).font = { bold: true };
    rows.forEach((r) => ws.addRow(r));
    ws.columns.forEach((c, i) => (c.width = [18, 18, 16, 12, 18, 28, 28][i]));
    const buf = await wb.xlsx.writeBuffer();
    return new NextResponse(buf, {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": 'attachment; filename="recent-changes.xlsx"',
      },
    });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Export failed" }, { status: 500 });
  }
}
