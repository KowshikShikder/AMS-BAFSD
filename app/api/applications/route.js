import { NextResponse } from "next/server";
import mongoose from "mongoose";
import dbConnect from "@/lib/dbConnect";
import Application from "@/models/Application";
import { getAuthFromRequest } from "@/lib/auth";
import {
  APPLICATION_TYPES,
  APPLICATION_TYPE_FIELDS,
  canViewAll,
  STATUS_ORDER,
  VERSIONS,
  CLASSES,
} from "@/lib/constants";
import { normalizeMobile } from "@/lib/textUtils";
import { buildEntry, parseQuery, scoreEntry } from "@/lib/search";
import { findDuplicates } from "@/lib/duplicates";
import { logAudit, createdChanges } from "@/lib/audit";

// A valid BD mobile (also accepts the +880 / 880 forms on old, un-normalised data)
const PHONE_OK_REGEX = "^(\\+?88)?01[3-9][0-9]{8}$";
// "Invalid mobile": the saved flag when present, otherwise judged from the raw number
const INVALID_PHONE_EXPR = {
  $cond: [
    { $eq: [{ $type: "$phoneInvalid" }, "bool"] },
    "$phoneInvalid",
    { $not: [{ $regexMatch: { input: { $ifNull: ["$phone", ""] }, regex: PHONE_OK_REGEX } }] },
  ],
};

function escapeRegex(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// POST /api/applications
// PUBLIC when unauthenticated (applicant self-service submission).
// When authenticated (any role — everyone may enter applications), the
// submitter is recorded and, only in that case, a Manual App Sl is honored.
export async function POST(req) {
  try {
    const body = await req.json();
    const { type, phone, appSl } = body;

    if (!Object.values(APPLICATION_TYPES).includes(type)) {
      return NextResponse.json(
        { error: "Invalid application type" },
        { status: 400 }
      );
    }

    const allowedFields = APPLICATION_TYPE_FIELDS[type];
    const doc = { type, phone };
    for (const field of allowedFields) {
      if (body[field] !== undefined && body[field] !== "") {
        doc[field] = String(body[field]).trim();
      }
    }

    // Temporary ID is accepted for EVERY application type (it used to be read
    // only for Admission, so it was silently dropped on other types).
    if (body.tempId !== undefined && String(body.tempId).trim()) {
      doc.tempId = String(body.tempId).trim();
    }

    if (!doc.name && type !== APPLICATION_TYPES.MISCELLANEOUS) {
      return NextResponse.json(
        { error: "Name is required" },
        { status: 400 }
      );
    }

    const auth = await getAuthFromRequest(req);
    if (auth) {
      doc.enteredBy = auth.sub;
      doc.enteredByName = auth.name;
      // Manual App Sl is only ever honored for a logged-in submitter.
      if (appSl && String(appSl).trim()) {
        doc.appSl = String(appSl).trim();
      }
    }

    if (!auth) {
      delete doc.through;
      delete doc.tempId;
    }

    // Store the mobile in its normalised form (+880 / 880 / Bangla digits -> 01XXXXXXXXX).
    // An invalid number is still saved (the form already warned and asked to confirm).
    const mobile = normalizeMobile(phone);
    if (!mobile.empty) doc.phone = mobile.value;

    await dbConnect();

    // Duplicate guard: same type + Name (typo tolerant) + Class + Mobile.
    // Staff may override after a second confirmation (confirmDuplicate: true).
    // Public applicants get a generic message — never another person's details.
    if (!(auth && body.confirmDuplicate === true)) {
      const dups = await findDuplicates({ type, name: doc.name, cls: doc.class, phone: doc.phone });
      if (dups.length) {
        if (!auth) {
          return NextResponse.json(
            {
              error:
                "An application with these details has already been submitted. Please contact the college office if you need help.",
              duplicate: true,
            },
            { status: 409 }
          );
        }
        return NextResponse.json(
          {
            error: "A matching application already exists.",
            duplicate: true,
            duplicates: dups.map((d) =>
              canViewAll(auth.role) || String(d.enteredBy) === auth.sub
                ? {
                    _id: String(d._id),
                    name: d.name,
                    class: d.class,
                    phone: d.phone,
                    appSl: d.appSl,
                    createdAt: d.createdAt,
                  }
                : { restricted: true, createdAt: d.createdAt } // entered by someone else
            ),
          },
          { status: 409 }
        );
      }
    }

    if (doc.tempId) {
      const dup = await Application.findOne({ tempId: doc.tempId }).select("appSl").lean();
      if (dup) {
        return NextResponse.json(
          { error: `This Temporary ID is already entered (Serial ${dup.appSl})` },
          { status: 409 }
        );
      }
    }

    if (doc.appSl) {
      const existing = await Application.findOne({ appSl: doc.appSl }).lean();
      if (existing) {
        return NextResponse.json(
          { error: `Serial "${doc.appSl}" is already in use` },
          { status: 409 }
        );
      }
    }

    const application = await Application.create(doc);
    await logAudit({
      application,
      action: "CREATE",
      changes: createdChanges(application, ["appSl", ...new Set([...allowedFields, "tempId"]), "phone"]),
      auth,
    });

    return NextResponse.json(
      {
        id: application._id.toString(),
        appSl: application.appSl, // the single serial number, also the tracking number
        status: application.status,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error(err);
    return NextResponse.json(
      { error: "Failed to submit application" },
      { status: 500 }
    );
  }
}

// GET /api/applications  (PROTECTED - admin/staff list with filters)
export async function GET(req) {
  try {
    const auth = await getAuthFromRequest(req);
    if (!auth) {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }

    await dbConnect();
    const { searchParams } = new URL(req.url);
    const type = searchParams.get("type");
    const status = searchParams.get("status");
    const version = searchParams.get("version");
    const shift = searchParams.get("shift");
    const cls = searchParams.get("class");
    const phone = searchParams.get("phone");
    const q = searchParams.get("q"); // universal fuzzy search
    const serial = (searchParams.get("serial") || "").trim(); // exact Tracking ID / Temporary ID
    const invalidPhone = searchParams.get("invalidPhone") === "1";
    const sort = searchParams.get("sort"); // "marks" to sort by exam marks
    const order = searchParams.get("order") === "asc" ? 1 : -1;
    const page = Math.max(parseInt(searchParams.get("page") || "1", 10), 1);
    const limit = Math.min(
      Math.max(parseInt(searchParams.get("limit") || "20", 10), 1),
      100
    );

    const filter = {};
    if (type) filter.type = type;
    if (status) filter.status = status;
    if (version) filter.version = version;
    if (shift) filter.shift = shift;
    if (cls) filter.class = cls;
    if (phone) filter.phone = { $regex: escapeRegex(phone.replace(/\D/g, "")), $options: "i" };
    const and = [];
    if (serial) {
      const exact = new RegExp(`^${escapeRegex(serial)}$`, "i");
      and.push({ $or: [{ appSl: exact }, { tempId: exact }] });
    }
    if (invalidPhone) and.push({ $expr: INVALID_PHONE_EXPR });
    if (and.length) filter.$and = and;

    // Entry role only ever sees applications they personally submitted.
    // (ObjectId cast is required because the status breakdown below uses
    // aggregate(), which — unlike find() — does not cast strings.)
    if (!canViewAll(auth.role)) {
      filter.enteredBy = new mongoose.Types.ObjectId(auth.sub);
    }

    // Universal fuzzy search: rank every candidate in memory (Mongo cannot do
    // typo-tolerant matching), then page through the ranked ids.
    let rankIds = null;
    if (q && q.trim()) {
      const qi = parseQuery(q);
      const pool = await Application.find(filter)
        .select(
          "name guardianName reference through remarks subject requirement phone class version shift category appSl tempId studentId nameKey guardianKey createdAt"
        )
        .lean();
      const scored = [];
      for (const d of pool) {
        const s = scoreEntry(buildEntry(d), qi);
        if (s > 0) scored.push({ id: d._id, s, t: new Date(d.createdAt).getTime() });
      }
      scored.sort((a, b) => b.s - a.s || a.t - b.t);
      rankIds = scored.slice(0, 2000).map((x) => x.id);
      filter._id = { $in: rankIds };
    }

    // Default list order ("serially"):
    //   Bangla Version KG→XII, then English Version KG→XII;
    //   inside each class: applications with a Reference first, then those
    //   with Remarks, then everything else; then by serial (entry) order.
    const rank = (list, field) => ({
      $let: {
        vars: { i: { $indexOfArray: [list, { $ifNull: [field, ""] }] } },
        in: { $cond: [{ $lt: ["$$i", 0] }, 99, "$$i"] },
      },
    });
    const hasText = (field) => ({
      $gt: [{ $strLenCP: { $ifNull: [field, ""] } }, 0],
    });
    const sortSpec =
      sort === "marks"
        ? { examMarks: order, _vRank: 1, _cRank: 1, createdAt: 1 }
        : rankIds
          ? { _rank: 1 } // closest match first
          : { _vRank: 1, _cRank: 1, _bucket: 1, createdAt: 1, appSl: 1 };

    // Status breakdown across the FULL filtered set (not just the current
    // page) — this is what the dashboard's status count cards should show.
    const statusFilter = { ...filter };
    delete statusFilter.status;

    const [items, total, statusAgg] = await Promise.all([
      Application.aggregate([
        { $match: filter },
        {
          $addFields: {
            ...(rankIds ? { _rank: { $indexOfArray: [rankIds, "$_id"] } } : {}),
            phoneBad: INVALID_PHONE_EXPR,
            _vRank: rank(VERSIONS, "$version"),
            _cRank: rank(CLASSES, "$class"),
            _bucket: {
              $cond: [
                hasText("$reference"),
                0,
                { $cond: [hasText("$remarks"), 1, 2] },
              ],
            },
          },
        },
        { $sort: sortSpec },
        { $skip: (page - 1) * limit },
        { $limit: limit },
        {
          $project: {
            _vRank: 0,
            _cRank: 0,
            _bucket: 0,
            _rank: 0,
            "documents.dataBase64": 0,
          },
        },
      ]),
      Application.countDocuments(filter),
      Application.aggregate([
        { $match: statusFilter },
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ]),
    ]);

    const statusCounts = {};
    STATUS_ORDER.forEach((s) => {
      statusCounts[s] = 0;
    });
    statusAgg.forEach((row) => {
      statusCounts[row._id] = row.count;
    });

    return NextResponse.json({
      items,
      total,
      page,
      totalPages: Math.ceil(total / limit) || 1,
      statusCounts,
    });
  } catch (err) {
    console.error(err);
    return NextResponse.json(
      { error: "Failed to fetch applications" },
      { status: 500 }
    );
  }
}
