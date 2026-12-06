import { NextResponse } from "next/server";
import dbConnect from "@/lib/dbConnect";
import { getAuthFromRequest } from "@/lib/auth";
import Candidate from "@/models/Candidate";

export async function GET(req, { params }) {
  const auth = await getAuthFromRequest(req);
  if (!auth) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  await dbConnect();
  const c = await Candidate.findOne({ tempId: String(params.tempId).trim() }).lean();
  if (!c) return NextResponse.json({ error: "No record found for this ID" }, { status: 404 });
  return NextResponse.json({ candidate: c });
}