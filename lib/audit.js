import AuditLog from "@/models/AuditLog";

const str = (v) => (v === undefined || v === null ? "" : String(v));

// [{ field, from, to }] for every field whose value really changed
export function diffFields(before, after, fields) {
  const out = [];
  for (const f of fields) {
    const a = str(before?.[f]);
    const b = str(after?.[f]);
    if (a !== b) out.push({ field: f, from: a, to: b });
  }
  return out;
}

// For a brand-new record: every filled field as "(empty) -> value"
export function createdChanges(doc, fields) {
  return fields
    .filter((f) => str(doc?.[f]) !== "")
    .map((f) => ({ field: f, from: "", to: str(doc[f]) }));
}

// Writes one history entry. Never throws (a logging problem must not lose the
// save the user just made) and skips the entry when nothing changed.
export async function logAudit({ application, action, changes, auth, note }) {
  try {
    if (!changes || changes.length === 0) return;
    await AuditLog.create({
      application: application._id,
      appSl: application.appSl,
      tempId: application.tempId || undefined,
      user: auth?.sub || undefined,
      userName: auth?.name || "Applicant (online)",
      action,
      changes,
      note: note || undefined,
    });
  } catch (err) {
    console.error("Audit log failed:", err);
  }
}
