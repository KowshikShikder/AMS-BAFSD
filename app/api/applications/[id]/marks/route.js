import { NextResponse } from "next/server";
import dbConnect from "@/lib/dbConnect";
import Application from "@/models/Application";
import { getAuthFromRequest } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { canChangeStatus } from "@/lib/constants";

// PATCH /api/applications/:id/marks (PROTECTED — same roles allowed to change status)
export async function PATCH(req, { params }) {
  try {
    const auth = await getAuthFromRequest(req);
    if (!auth) {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }
    if (!canChangeStatus(auth.role)) {
      return NextResponse.json(
        { error: "Your role cannot update exam marks" },
        { status: 403 }
      );
    }

    const { examMarks } = await req.json();
    const marks = examMarks === null || examMarks === "" ? null : Number(examMarks);
    if (marks !== null && (Number.isNaN(marks) || marks < 0)) {
      return NextResponse.json({ error: "Marks must be a non-negative number" }, { status: 400 });
    }

    await dbConnect();
    const application = await Application.findByIdAndUpdate(
      params.id,
      {
        examMarks: marks,
        examMarksUpdatedBy: auth.sub,
        examMarksUpdatedByName: auth.name,
        examMarksUpdatedAt: new Date(),
      },
      { new: false } // returns the record as it was, so the old marks can be logged
    );
    if (!application) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const before = application.examMarks ?? null;
    if (String(before ?? "") !== String(marks ?? "")) {
      await logAudit({
        application,
        action: "MARKS",
        changes: [{ field: "examMarks", from: before ?? "", to: marks ?? "" }],
        auth,
      });
    }
    application.examMarks = marks; // respond with the updated values
    application.examMarksUpdatedByName = auth.name;
    return NextResponse.json({ application });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Failed to update marks" }, { status: 500 });
  }
}
