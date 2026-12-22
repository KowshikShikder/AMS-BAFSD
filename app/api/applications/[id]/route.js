import { NextResponse } from "next/server";
import dbConnect from "@/lib/dbConnect";
import Application from "@/models/Application";
import ActivityLog from "@/models/ActivityLog";
import { getAuthFromRequest } from "@/lib/auth";
import { STATUS, APPLICATION_TYPE_FIELDS, ROLES, canChangeStatus, canEditDetails, canViewAll } from "@/lib/constants";
import { normalizeMobile } from "@/lib/textUtils";
import { logAudit, diffFields } from "@/lib/audit";
import { notifyOwner } from "@/lib/notify";
import { sendSMS, statusChangeMessage } from "@/lib/sms";

// GET /api/applications/:id (PROTECTED)
export async function GET(req, { params }) {
  try {
    const auth = await getAuthFromRequest(req);
    if (!auth) {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }
    await dbConnect();
    const application = await Application.findById(params.id).lean();
    if (!application) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    if (!canViewAll(auth.role) && String(application.enteredBy) !== auth.sub) {
      return NextResponse.json({ error: "Not authorized to view this application" }, { status: 403 });
    }
    return NextResponse.json({ application });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Failed to fetch" }, { status: 500 });
  }
}

// PATCH /api/applications/:id  (PROTECTED - staff/admin change status)
export async function PATCH(req, { params }) {
  try {
    const auth = await getAuthFromRequest(req);
    if (!auth) {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }
    if (!canChangeStatus(auth.role)) {
      return NextResponse.json(
        { error: "Your role cannot change application status" },
        { status: 403 }
      );
    }

    const { status, note } = await req.json();
    if (!Object.values(STATUS).includes(status)) {
      return NextResponse.json({ error: "Invalid status" }, { status: 400 });
    }

    await dbConnect();
    const application = await Application.findById(params.id);
    if (!application) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const previousStatus = application.status;
    application.status = status;
    application.statusHistory.push({
      status,
      changedBy: auth.sub,
      changedByName: auth.name,
      note: note || "",
    });
    await application.save();

    if (previousStatus !== status) {
      await logAudit({
        application,
        action: "STATUS",
        changes: [{ field: "status", from: previousStatus, to: status }],
        auth,
        note: note || undefined,
      });
    }

    await ActivityLog.create({
      user: auth.sub,
      userName: auth.name,
      action: "STATUS_CHANGE",
      application: application._id,
      appSl: application.appSl,
      meta: { from: previousStatus, to: status, note: note || "" },
    });

    // Tell the owner (Super Admin) whenever the Principal changes a status
    if (auth.role === ROLES.ADMIN_PRINCIPAL && previousStatus !== status) {
      await notifyOwner({
        type: "STATUS",
        application,
        byName: auth.name,
        byId: auth.sub,
        from: previousStatus,
        to: status,
        text: note || "",
      });
    }

    // Fire-and-forget SMS notification (does not block the response on failure)
    sendSMS(application.phone, statusChangeMessage(application)).catch(() => {});

    return NextResponse.json({ application });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Failed to update status" }, { status: 500 });
  }
}

// PUT /api/applications/:id  — edit any detail (same roles as status change)
export async function PUT(req, { params }) {
  try {
    const auth = await getAuthFromRequest(req);
    if (!auth) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    if (!canEditDetails(auth.role)) {
      return NextResponse.json({ error: "Your role cannot edit applications" }, { status: 403 });
    }
    const body = await req.json();
    await dbConnect();
    const application = await Application.findById(params.id);
    if (!application) return NextResponse.json({ error: "Not found" }, { status: 404 });
    if (auth.role === ROLES.ENTRY && String(application.enteredBy) !== auth.sub) {
      return NextResponse.json({ error: "You can edit only your own entries" }, { status: 403 });
    }

    const allowed = [...new Set([...(APPLICATION_TYPE_FIELDS[application.type] || []), "tempId", "phone"])];
    const changed = {};
    for (const f of allowed) {
      if (body[f] === undefined) continue;
      let v = String(body[f]).trim();
      if (f === "phone" && v) v = normalizeMobile(v).value; // 01XXXXXXXXX when valid
      if ((application[f] || "") !== v) {
        changed[f] = { from: application[f] || "", to: v };
        application[f] = v || undefined;
      }
    }
    if (Object.keys(changed).length === 0) {
      return NextResponse.json({ application });
    }
    // Temporary ID must stay unique
    if (changed.tempId && changed.tempId.to) {
      const clash = await Application.findOne({
        tempId: changed.tempId.to,
        _id: { $ne: application._id },
      }).select("_id");
      if (clash) {
        return NextResponse.json(
          { error: "This Temporary ID is already used by another application" },
          { status: 409 }
        );
      }
    }
    await application.save();
    await logAudit({
      application,
      action: "EDIT",
      changes: Object.entries(changed).map(([field, c]) => ({ field, from: c.from, to: c.to })),
      auth,
    });
    await ActivityLog.create({
      user: auth.sub,
      userName: auth.name,
      action: "EDIT",
      application: application._id,
      appSl: application.appSl,
      meta: changed,
    });
    return NextResponse.json({ application });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Failed to save changes" }, { status: 500 });
  }
}
