// Human labels used by the edit history / recent-changes screens.
export const FIELD_LABELS = {
  appSl: "Serial No",
  tempId: "Temporary ID",
  phone: "Mobile",
  name: "Name",
  guardianName: "Guardian Name",
  class: "Class",
  version: "Version",
  shift: "Shift",
  group: "Group",
  studentId: "Student ID",
  reqShift: "Requested Shift",
  reqVersion: "Requested Version",
  subject: "Subject",
  requirement: "Requirement",
  category: "Category",
  remarks: "Remarks",
  reference: "Reference",
  through: "From / Through",
  status: "Status",
  principalNote: "Principal note",
  examMarks: "Exam Marks",
  documents: "Documents",
  type: "Type",
};

export const AUDIT_ACTIONS = {
  CREATE: "Created",
  EDIT: "Edited",
  STATUS: "Status changed",
  MARKS: "Marks changed",
  DOCUMENT: "Document",
  NOTE: "Note",
  IMPORT_CREATE: "Imported (new)",
  IMPORT_UPDATE: "Imported (update)",
};

export function fieldLabel(f) {
  return FIELD_LABELS[f] || f;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// "20 Dec, 3:45 PM"
export function formatWhen(dateLike) {
  const d = new Date(dateLike);
  let h = d.getHours();
  const ampm = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  return `${d.getDate()} ${MONTHS[d.getMonth()]}, ${h}:${String(d.getMinutes()).padStart(2, "0")} ${ampm}`;
}

const show = (v) => (v === undefined || v === null || v === "" ? "(empty)" : String(v));

// "Mobile: 0171… to 0181…"  (created records list the fields without "to")
export function formatChange(c, created) {
  return created
    ? `${fieldLabel(c.field)}: ${show(c.to)}`
    : `${fieldLabel(c.field)}: ${show(c.from)} to ${show(c.to)}`;
}

// "20 Dec, 3:45 PM - Rahim - Mobile: 0171... to 0181..."
export function formatHistoryLine(entry) {
  const created = entry.action === "CREATE" || entry.action === "IMPORT_CREATE";
  const body = (entry.changes || []).map((c) => formatChange(c, created)).join("; ");
  const head = created ? `${AUDIT_ACTIONS[entry.action] || "Created"} — ` : "";
  return `${formatWhen(entry.createdAt)} - ${entry.userName || "Unknown"} - ${head}${body}`;
}
