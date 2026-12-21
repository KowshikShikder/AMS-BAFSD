"use client";
import { useState } from "react";
import {
  APPLICATION_TYPE_FIELDS, VERSIONS, SHIFTS, CLASSES, CATEGORIES, GROUPS,
} from "@/lib/constants";
import { normalizeMobile } from "@/lib/textUtils";
import { normalizeClass } from "@/lib/classUtils";
import MobileInput from "@/components/MobileInput";

const LABELS = {
  version: "Version", shift: "Shift", class: "Class", group: "Group", name: "Name",
  guardianName: "Guardian Name", studentId: "Student ID", reqShift: "Requested Shift",
  reqVersion: "Requested Version", subject: "Subject", requirement: "Requirement",
  category: "Category", remarks: "Remarks", reference: "Reference",
  through: "From / Through", tempId: "Temporary ID", phone: "Mobile Number",
};
const OPTIONS = {
  version: VERSIONS, reqVersion: VERSIONS, shift: SHIFTS, reqShift: SHIFTS,
  class: CLASSES, category: CATEGORIES, group: GROUPS,
};

export default function EditApplicationForm({ application, onSaved, onCancel }) {
  const fields = [...new Set([...(APPLICATION_TYPE_FIELDS[application.type] || []), "tempId", "phone"])];
  const [vals, setVals] = useState(() =>
    Object.fromEntries(fields.map((f) => [f, application[f] || ""]))
  );
  const [phoneTouched, setPhoneTouched] = useState(true);
  const [phoneConfirm, setPhoneConfirm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  function trySave() {
    const m = normalizeMobile(vals.phone);
    if (!m.empty && !m.valid && !phoneConfirm) {
      setPhoneConfirm(true);
      return;
    }
    save();
  }

  async function save() {
    setPhoneConfirm(false);
    setSaving(true);
    setError("");
    try {
      const res = await fetch(`/api/applications/${application._id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(vals),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Save failed");
      onSaved(data.application);
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="dm-card" style={{ background: "#fffdf6", borderColor: "#f1deaa" }}>
      <h3>Edit Details</h3>
      {error && <div className="alert alert-error" style={{ marginBottom: 10 }}>{error}</div>}
      <div className="field-grid">
        {fields.map((f) =>
          f === "phone" ? (
            <MobileInput
              key={f}
              id="editPhone"
              value={vals.phone}
              onChange={(v) => { setVals({ ...vals, phone: v }); setPhoneConfirm(false); }}
              onBlur={() => setPhoneTouched(true)}
              touched={phoneTouched}
            />
          ) : (
          <div className="field" key={f}>
            <label>{LABELS[f] || f}</label>
            {OPTIONS[f] ? (
              <select value={vals[f]} onChange={(e) => setVals({ ...vals, [f]: e.target.value })}>
                <option value="">—</option>
                {/* keep a saved value that is not in the list visible instead of blanking it */}
                {vals[f] && !OPTIONS[f].includes(vals[f]) && (
                  <option value={vals[f]}>{vals[f]} (not in list)</option>
                )}
                {OPTIONS[f].map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
            ) : (
              <input value={vals[f]} onChange={(e) => setVals({ ...vals, [f]: e.target.value })} />
            )}
          </div>
          )
        )}
      </div>
      {phoneConfirm && (
        <div className="dup-box" role="alert">
          <strong>⚠ {normalizeMobile(vals.phone).reason}</strong>
          <div className="dup-actions">
            <button className="btn btn-primary" onClick={() => setPhoneConfirm(false)}>Fix the number</button>
            <button className="btn btn-ghost" onClick={save}>Save with this number anyway</button>
          </div>
        </div>
      )}
      <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
        <button className="btn btn-primary" onClick={trySave} disabled={saving}>
          {saving ? "Saving…" : "Save Changes"}
        </button>
        <button className="btn btn-ghost" onClick={onCancel} disabled={saving}>Cancel</button>
      </div>
    </div>
  );
}
