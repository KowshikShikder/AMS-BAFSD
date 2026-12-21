import { NextResponse } from "next/server";
import dbConnect from "@/lib/dbConnect";
import { getAuthFromRequest } from "@/lib/auth";
import { canViewAll } from "@/lib/constants";
import { findDuplicates } from "@/lib/duplicates";

// POST /api/applications/check-duplicate  (PROTECTED)
// body: { type, name, class, phone, excludeId? } — read-only live check used by the form.
export async function POST(req) {
  try {
    const auth = await getAuthFromRequest(req);
    if (!auth) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    const b = await req.json();
    await dbConnect();
    const dups = await findDuplicates({
      type: b.type,
      name: b.name,
      cls: b.class,
      phone: b.phone,
      excludeId: b.excludeId,
    });
    return NextResponse.json({
      duplicates: dups.map((d) =>
        canViewAll(auth.role) || String(d.enteredBy) === auth.sub
          ? { _id: String(d._id), name: d.name, class: d.class, phone: d.phone, appSl: d.appSl, createdAt: d.createdAt }
          : { restricted: true, createdAt: d.createdAt }
      ),
    });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Duplicate check failed" }, { status: 500 });
  }
}
