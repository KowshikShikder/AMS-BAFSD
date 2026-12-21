import { NextResponse } from "next/server";
import dbConnect from "@/lib/dbConnect";
import { getAuthFromRequest } from "@/lib/auth";
import { canViewAll } from "@/lib/constants";
import { findDuplicateGroups } from "@/lib/duplicates";

// GET /api/applications/duplicates (PROTECTED) — list-only, never deletes anything.
export async function GET(req) {
  try {
    const auth = await getAuthFromRequest(req);
    if (!auth) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    await dbConnect();
    const groups = await findDuplicateGroups(canViewAll(auth.role) ? {} : { enteredBy: auth.sub });
    return NextResponse.json({ groups });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Failed to find duplicates" }, { status: 500 });
  }
}
