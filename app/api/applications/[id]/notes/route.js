import { NextResponse } from "next/server";
import dbConnect from "@/lib/dbConnect";
import Application from "@/models/Application";
import { getAuthFromRequest } from "@/lib/auth";
import { canChangeStatus, ROLES } from "@/lib/constants";
import { logAudit } from "@/lib/audit";
import { notifyOwner } from "@/lib/notify";

// POST /api/applications/:id/notes  { text }  (PROTECTED)
// The Principal leaves a specific instruction; it is saved in the record's
// history and sent to the owner as a notification.
export async function POST(req, { params }) {
  try {
    const auth = await getAuthFromRequest(req);
    if (!auth) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    if (!canChangeStatus(auth.role)) {
      return NextResponse.json({ error: "Your role cannot add notes" }, { status: 403 });
    }
    const { text } = await req.json();
    const note = String(text || "").trim().slice(0, 1000);
    if (!note) return NextResponse.json({ error: "Write a note first" }, { status: 400 });

    await dbConnect();
    const application = await Application.findById(params.id).select("appSl name subject").lean();
    if (!application) return NextResponse.json({ error: "Not found" }, { status: 404 });

    await logAudit({
      application,
      action: "NOTE",
      changes: [{ field: "principalNote", from: "", to: note }],
      auth,
    });
    if (auth.role !== ROLES.SUPER_ADMIN) {
      await notifyOwner({ type: "NOTE", application, byName: auth.name, byId: auth.sub, text: note });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Failed to save note" }, { status: 500 });
  }
}
