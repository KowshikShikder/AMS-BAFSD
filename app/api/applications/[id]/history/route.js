import { NextResponse } from "next/server";
import dbConnect from "@/lib/dbConnect";
import Application from "@/models/Application";
import AuditLog from "@/models/AuditLog";
import { getAuthFromRequest } from "@/lib/auth";
import { canViewAll } from "@/lib/constants";

// GET /api/applications/:id/history (PROTECTED) — newest first
export async function GET(req, { params }) {
  try {
    const auth = await getAuthFromRequest(req);
    if (!auth) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    await dbConnect();
    const app = await Application.findById(params.id).select("enteredBy").lean();
    if (!app) return NextResponse.json({ error: "Not found" }, { status: 404 });
    if (!canViewAll(auth.role) && String(app.enteredBy) !== auth.sub) {
      return NextResponse.json({ error: "Not authorized" }, { status: 403 });
    }
    const history = await AuditLog.find({ application: params.id }).sort({ createdAt: -1 }).limit(500).lean();
    return NextResponse.json({ history });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Failed to load history" }, { status: 500 });
  }
}
