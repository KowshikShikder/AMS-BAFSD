"use client";

import { useState } from "react";
import StatusBadge from "./StatusBadge";
import DocumentUpload from "./DocumentUpload";
import SeatCapacityBox from "./SeatCapacityBox";
import EditApplicationForm from "./EditApplicationForm";
import HistoryPanel from "./HistoryPanel";
import { normalizeMobile } from "@/lib/textUtils";
import {
  APPLICATION_TYPE_LABELS,
  APPLICATION_TYPE_FIELDS,
  STATUS_ORDER,
  STATUS_LABELS,
} from "@/lib/constants";

const FIELD_LABELS = {
  version: "Version",
  shift: "Shift",
  class: "Class",
  group: "Group",
  studentId: "Student ID",
  reqShift: "Requested Shift",
  reqVersion: "Requested Version",
  subject: "Subject",
  requirement: "Requirement",
  name: "Name",
  guardianName: "Guardian Name",
  category: "Category",
  remarks: "Remarks",
  reference: "Reference",
  through: "From / Through",
};

// Top tiles (most important, always visible when the type has them)
const KEY_TILES = ["version", "shift", "class", "category"];

// Detail rows below the tiles, in reading order.
// "always" rows show "—" when empty; the rest appear only when filled.
const DETAIL_ROWS = [
  { key: "reference", always: true },
  { key: "remarks", always: true },
  { key: "guardianName" },
  { key: "phone", label: "Mobile No." },
  { key: "through" },
  { key: "group" },
  { key: "studentId" },
  { key: "reqVersion" },
  { key: "reqShift" },
  { key: "subject" },
  { key: "requirement" },
];

// Excel sometimes drops the leading 0 of a mobile number (1623038224)
function showPhone(p) {
  const s = String(p || "").trim();
  return /^1\d{9}$/.test(s) ? `0${s}` : s;
}

function Card({ title, children }) {
  return (
    <section className="dm-card">
      <h3>{title}</h3>
      {children}
    </section>
  );
}

export default function ApplicationDetailModal({ application, canEdit, canEditDetails = canEdit, onClose, onUpdated }) {
  const [status, setStatus] = useState(application.status);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [documents, setDocuments] = useState(application.documents || []);
  const [copied, setCopied] = useState(false);
  const [editing, setEditing] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [marks, setMarks] = useState(
    application.examMarks === null || application.examMarks === undefined
      ? ""
      : String(application.examMarks)
  );
  const [savingMarks, setSavingMarks] = useState(false);
  const [marksError, setMarksError] = useState("");

  const fields = APPLICATION_TYPE_FIELDS[application.type] || [];
  const tiles = KEY_TILES.filter((f) => fields.includes(f));
  const rows = DETAIL_ROWS.filter(
    (r) => (r.always && fields.includes(r.key)) || application[r.key]
  );
  const marksText =
    application.examMarks === null || application.examMarks === undefined
      ? "Not entered"
      : application.examMarks;

  async function handleSaveStatus() {
    setSaving(true);
    setError("");
    try {
      const res = await fetch(`/api/applications/${application._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, note }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Update failed");
      onUpdated(data.application);
      setNote("");
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  function handleCopyLink() {
    const url = `${window.location.origin}/track?id=${encodeURIComponent(application.appSl)}`;
    navigator.clipboard.writeText(url).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  async function handleSaveMarks() {
    setSavingMarks(true);
    setMarksError("");
    try {
      const res = await fetch(`/api/applications/${application._id}/marks`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ examMarks: marks === "" ? null : Number(marks) }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save marks");
      onUpdated(data.application);
    } catch (err) {
      setMarksError(err.message);
    } finally {
      setSavingMarks(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal modal--wide dm" onClick={(e) => e.stopPropagation()}>
        {/* 1. Header: who + serial + current status */}
        <header className="dm-head">
          <div style={{ minWidth: 0 }}>
            <span className="eyebrow">{APPLICATION_TYPE_LABELS[application.type]}</span>
            <h2 className="dm-name">{application.name || application.subject || "—"}</h2>
            <div className="dm-serial">
              Serial No <b>{application.appSl}</b>
            </div>
          </div>
          <div className="dm-head-side">
            <StatusBadge status={application.status} />
            {(() => {
              const m = normalizeMobile(application.phone);
              return !m.empty && !m.valid ? <span className="tag-warn">Check mobile</span> : null;
            })()}
            <button className="btn btn-ghost btn-sm" onClick={() => setShowHistory((v) => !v)}>
              History
            </button>
            {canEditDetails && !editing && (
              <button className="btn btn-accent btn-sm" onClick={() => setEditing(true)}>
                ✎ Edit Details
              </button>
            )}
          </div>
        </header>

        {/* 2. Key facts as tiles: Version · Shift · Class · Category · Marks */}
        <div className="dm-key">
          {tiles.map((f) => (
            <div className="dm-tile" key={f}>
              <small>{FIELD_LABELS[f]}</small>
              <strong>{application[f] || "—"}</strong>
            </div>
          ))}
          <div className="dm-tile dm-tile--marks">
            <small>Exam Marks</small>
            <strong>{marksText}</strong>
          </div>
        </div>

        {showHistory && (
          <HistoryPanel applicationId={application._id} onClose={() => setShowHistory(false)} />
        )}

        {/* 3. Details (or the edit form) */}
        {editing ? (
          <EditApplicationForm
            application={application}
            onCancel={() => setEditing(false)}
            onSaved={(a) => {
              onUpdated(a);
              setEditing(false);
            }}
          />
        ) : (
        <div className="dm-info">
          {rows.map((r) => (
            <div className="dm-row" key={r.key}>
              <span>{r.label || FIELD_LABELS[r.key]}</span>
              <b>
                {(r.key === "phone" ? showPhone(application.phone) : application[r.key]) || "—"}
              </b>
            </div>
          ))}
          {application.enteredByName && (
            <div className="dm-row">
              <span>Entered by</span>
              <b>
                {application.enteredByName}
                {application.manualAppSl && (
                  <span className="text-muted" style={{ fontWeight: 400 }}> (manual serial)</span>
                )}
              </b>
            </div>
          )}
        </div>
        )}

        {application.version && application.class && (
          <SeatCapacityBox version={application.version} studentClass={application.class} />
        )}

        {/* 4. Actions & history */}
        {canEdit && (
          <Card title="Update Status">
            {error && (
              <div className="alert alert-error" style={{ marginBottom: 12 }}>
                {error}
              </div>
            )}
            <div className="field-grid" style={{ marginBottom: 12 }}>
              <div className="field">
                <label htmlFor="detailStatus">New Status</label>
                <select id="detailStatus" value={status} onChange={(e) => setStatus(e.target.value)}>
                  {STATUS_ORDER.map((s) => (
                    <option key={s} value={s}>
                      {STATUS_LABELS[s]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="detailNote">Note (optional)</label>
                <input
                  id="detailNote"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Reason / comment"
                />
              </div>
            </div>
            <button className="btn btn-accent" onClick={handleSaveStatus} disabled={saving}>
              {saving ? "Saving…" : "Save Status"}
            </button>
          </Card>
        )}

        <Card title="Status Timeline">
          <div className="timeline">
            {[...(application.statusHistory || [])].reverse().map((h, idx) => (
              <div className="timeline-item" key={idx}>
                <div className="timeline-item__title">
                  <StatusBadge status={h.status} />
                </div>
                <div className="timeline-item__meta">
                  {new Date(h.changedAt).toLocaleString()}
                  {h.changedByName ? ` · by ${h.changedByName}` : ""}
                </div>
                {h.note && <div className="timeline-item__note">{h.note}</div>}
              </div>
            ))}
          </div>
        </Card>

        <Card title="Documents">
          <DocumentUpload
            applicationId={application._id}
            documents={documents}
            onChange={setDocuments}
          />
        </Card>

        {canEdit && (
          <Card title="Update Exam Marks">
            {marksError && (
              <div className="alert alert-error" style={{ marginBottom: 12 }}>
                {marksError}
              </div>
            )}
            <div style={{ display: "flex", gap: 10, alignItems: "flex-end", flexWrap: "wrap" }}>
              <div className="field" style={{ maxWidth: 160 }}>
                <label htmlFor="examMarks">Marks</label>
                <input
                  id="examMarks"
                  type="number"
                  min="0"
                  value={marks}
                  onChange={(e) => setMarks(e.target.value)}
                  placeholder="e.g. 78"
                />
              </div>
              <button className="btn btn-accent" onClick={handleSaveMarks} disabled={savingMarks}>
                {savingMarks ? "Saving…" : "Save Marks"}
              </button>
            </div>
          </Card>
        )}

        {/* 5. Footer (always visible at the bottom): copy link · PDF · close */}
        <footer className="dm-foot">
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button className="btn btn-ghost btn-sm" onClick={handleCopyLink}>
              {copied ? "✓ Link copied" : "Copy tracking link"}
            </button>
            <a
              className="btn btn-ghost btn-sm"
              href={`/api/applications/${application._id}/pdf`}
              target="_blank"
              rel="noreferrer"
            >
              Download PDF
            </a>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={onClose}>
            Close
          </button>
        </footer>
      </div>
    </div>
  );
}
