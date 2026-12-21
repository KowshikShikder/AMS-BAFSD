import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import dbConnect from "@/lib/dbConnect";
import Application from "@/models/Application";
import { getAuthFromRequest } from "@/lib/auth";
import {
  APPLICATION_TYPE_LABELS,
  STATUS_LABELS,
  canManageData,
} from "@/lib/constants";

export const runtime = "nodejs";

// GET /api/applications/export  (PROTECTED - Super Admin only, enforced in middleware too)
export async function GET(req) {
  try {
    const auth = await getAuthFromRequest(req);
    if (!auth || !canManageData(auth.role)) {
      return NextResponse.json({ error: "Not authorized for this action" }, { status: 403 });
    }

    await dbConnect();
    const { searchParams } = new URL(req.url);
    const type = searchParams.get("type");
    const status = searchParams.get("status");
    const filter = {};
    if (type) filter.type = type;
    if (status) filter.status = status;

    const items = await Application.find(filter).sort({ createdAt: 1 }).lean();

    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Applications");

    // Column order follows the college's Application Register sheet.
    // "Marks" and "Comments" are blank manual columns of that register.
    sheet.columns = [
      { header: "SL", key: "sl", width: 6 },
      { header: "Type", key: "type", width: 14 },
      { header: "Version", key: "version", width: 10 },
      { header: "Shift", key: "shift", width: 10 },
      { header: "Class", key: "class", width: 8 },
      { header: "Category", key: "category", width: 10 },
      { header: "Name", key: "name", width: 24 },
      { header: "Remarks", key: "remarks", width: 22 },
      { header: "Mobile", key: "phone", width: 15 },
      { header: "From/Through", key: "through", width: 16 },
      { header: "Marks", key: "marksBlank", width: 8 },
      { header: "Reference", key: "reference", width: 22 },
      { header: "Comments", key: "comments", width: 16 },
      { header: "App Sl", key: "appSl", width: 12 },
      { header: "Guardian Name", key: "guardianName", width: 24 },
      { header: "Group", key: "group", width: 12 },
      { header: "Student ID", key: "studentId", width: 12 },
      { header: "Req. Shift", key: "reqShift", width: 11 },
      { header: "Req. Version", key: "reqVersion", width: 12 },
      { header: "Subject", key: "subject", width: 16 },
      { header: "Requirement", key: "requirement", width: 20 },
      { header: "Status", key: "status", width: 12 },
      { header: "Exam Marks", key: "examMarks", width: 11 },
      { header: "Temp ID", key: "tempId", width: 12 },
      { header: "Submitted At", key: "createdAt", width: 22 },
    ];
    sheet.getRow(1).font = { bold: true };

    items.forEach((it, idx) => {
      sheet.addRow({
        sl: idx + 1,
        type: APPLICATION_TYPE_LABELS[it.type] || it.type,
        version: it.version || "",
        shift: it.shift || "",
        class: it.class || "",
        category: it.category || "",
        name: it.name || "",
        remarks: it.remarks || "",
        phone: it.phone || "",
        through: it.through || "",
        marksBlank: "",
        reference: it.reference || "",
        comments: "",
        appSl: it.appSl,
        guardianName: it.guardianName || "",
        group: it.group || "",
        studentId: it.studentId || "",
        reqShift: it.reqShift || "",
        reqVersion: it.reqVersion || "",
        subject: it.subject || "",
        requirement: it.requirement || "",
        status: STATUS_LABELS[it.status] || it.status,
        examMarks: it.examMarks ?? "",
        tempId: it.tempId || "",
        createdAt: new Date(it.createdAt).toLocaleString("en-US", { timeZone: "Asia/Dhaka" }),
      });
    });

    sheet.getColumn("phone").numFmt = "@"; // keep leading zero
    sheet.getColumn("appSl").numFmt = "@";
    sheet.getColumn("tempId").numFmt = "@";

    const buffer = await workbook.xlsx.writeBuffer();

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="applications-${Date.now()}.xlsx"`,
      },
    });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Failed to export" }, { status: 500 });
  }
}