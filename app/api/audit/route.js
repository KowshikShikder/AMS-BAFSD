import { NextResponse } from "next/server";
import dbConnect from "@/lib/dbConnect";
import AuditLog from "@/models/AuditLog";
import { getAuthFromRequest } from "@/lib/auth";
import { canViewAll } from "@/lib/constants";
import { buildAuditFilter } from "@/lib/auditFilter";

// GET /api/audit (PROTECTED) — global "Recent changes", read-only
export async function GET(req) {
  try {
    const auth = await getAuthFromRequest(req);
    if (!auth) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    if (!canViewAll(auth.role)) return NextResponse.json({ error: "Not authorized" }, { status: 403 });
    const { searchParams } = new URL(req.url);
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
    const limit = Math.min(100, parseInt(searchParams.get("limit") || "50", 10));
    const filter = buildAuditFilter(searchParams);
    await dbConnect();
    const [items, total, users] = await Promise.all([
      AuditLog.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      AuditLog.countDocuments(filter),
      AuditLog.distinct("userName"),
    ]);
    return NextResponse.json({ items, total, page, pages: Math.ceil(total / limit) || 1, users: users.filter(Boolean).sort() });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Failed to load changes" }, { status: 500 });
  }
}
