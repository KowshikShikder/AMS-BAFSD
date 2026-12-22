"use client";

import { useEffect, useState, useCallback } from "react";
import StatusBadge from "@/components/StatusBadge";
import { STATUS, STATUS_LABELS, STATUS_ORDER, VERSION_ABBREV, SHIFT_ABBREV } from "@/lib/constants";

const TABS = [
  { key: "", label: "All" },
  { key: STATUS.APPLIED, label: "Applied" },
  { key: STATUS.SHORT_LISTED, label: "Short Listed" },
  { key: STATUS.APPROVED, label: "Approved" },
  { key: STATUS.DECLINED, label: "Declined" },
];

// Simple, phone-first view for the Principal: find an application, read the
// essentials, approve / decline, and leave a note for the office.
export default function PrincipalPage() {
  const [tab, setTab] = useState(STATUS.SHORT_LISTED);
  const [qInput, setQInput] = useState("");
  const [q, setQ] = useState("");
  const [items, setItems] = useState([]);
  const [counts, setCounts] = useState({});
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(null); // full application
  const [note, setNote] = useState("");
  const [confirm, setConfirm] = useState(""); // status waiting for confirmation
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    const t = setTimeout(() => setQ(qInput.trim()), 300);
    return () => clearTimeout(t);
  }, [qInput]);
  useEffect(() => setPage(1), [tab, q]);

  const load = useCallback(async () => {
    setLoading(true);
    const p = new URLSearchParams({ type: "admission", page: String(page), limit: "15" });
    if (tab) p.set("status", tab);
    if (q) p.set("q", q);
    const res = await fetch(`/api/applications?${p}`);
    const d = await res.json();
    setItems(d.items || []);
    setPages(d.totalPages || 1);
    setCounts(d.statusCounts || {});
    setLoading(false);
  }, [tab, q, page]);
  useEffect(() => {
    load();
  }, [load]);

  async function openCard(id) {
    setMsg("");
    setNote("");
    setConfirm("");
    const res = await fetch(`/api/applications/${id}`);
    const d = await res.json();
    if (res.ok) setOpen(d.application);
  }

  async function changeStatus(status) {
    setBusy(true);
    setMsg("");
    try {
      const res = await fetch(`/api/applications/${open._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, note: note.trim() }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Failed");
      setOpen({ ...open, status });
      setConfirm("");
      setNote("");
      setMsg(`Status set to ${STATUS_LABELS[status]} ✓`);
      load();
    } catch (e) {
      setMsg(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function sendNote() {
    if (!note.trim()) return;
    setBusy(true);
    setMsg("");
    try {
      const res = await fetch(`/api/applications/${open._id}/notes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: note }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Failed");
      setNote("");
      setMsg("Note sent ✓");
    } catch (e) {
      setMsg(e.message);
    } finally {
      setBusy(false);
    }
  }

  const Row = ({ label, value }) =>
    value ? (
      <div className="pv-row">
        <span>{label}</span>
        <b>{value}</b>
      </div>
    ) : null;

  return (
    <div className="pv">
      <h1 className="page-title" style={{ marginBottom: 8 }}>Applications</h1>

      <input
        className="pv-search"
        placeholder="Search name, serial, mobile…"
        value={qInput}
        onChange={(e) => setQInput(e.target.value)}
        autoComplete="off"
      />

      <div className="pv-tabs">
        {TABS.map((t) => (
          <button key={t.key} className={tab === t.key ? "on" : ""} onClick={() => setTab(t.key)}>
            {t.label}
            {t.key && counts[t.key] !== undefined ? ` · ${counts[t.key]}` : ""}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="text-muted">Loading…</p>
      ) : items.length === 0 ? (
        <p className="text-muted">No applications found.</p>
      ) : (
        items.map((it) => (
          <button className="pv-card" key={it._id} onClick={() => openCard(it._id)}>
            <div className="pv-card__top">
              <b>{it.name || it.subject || "—"}</b>
              <StatusBadge status={it.status} />
            </div>
            <div className="pv-card__meta">
              Class {it.class || "—"} · {VERSION_ABBREV[it.version] || it.version || "—"} · {SHIFT_ABBREV[it.shift] || it.shift || "—"}
              {it.category ? ` · ${it.category}` : ""}
            </div>
            <div className="pv-card__meta">
              Serial {it.appSl}
              {it.reference ? ` · Ref: ${it.reference}` : ""}
            </div>
          </button>
        ))
      )}

      {pages > 1 && (
        <div className="pv-pager">
          <button className="btn btn-ghost" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>← Prev</button>
          <span>{page} / {pages}</span>
          <button className="btn btn-ghost" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>Next →</button>
        </div>
      )}

      {open && (
        <div className="pv-sheet-bg" onClick={() => setOpen(null)}>
          <div className="pv-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="pv-sheet__head">
              <div>
                <h2>{open.name || open.subject}</h2>
                <small>Serial {open.appSl}</small>
              </div>
              <button className="btn btn-ghost" onClick={() => setOpen(null)}>✕</button>
            </div>
            <StatusBadge status={open.status} />

            <div className="pv-info">
              <Row label="Class" value={open.class} />
              <Row label="Version / Shift" value={[open.version, open.shift].filter(Boolean).join(" · ")} />
              <Row label="Category" value={open.category} />
              <Row label="Guardian" value={open.guardianName} />
              <Row label="Mobile" value={open.phone} />
              <Row label="Reference" value={open.reference} />
              <Row label="From / Through" value={open.through} />
              <Row label="Remarks" value={open.remarks} />
              <Row label="Exam marks" value={open.examMarks != null ? String(open.examMarks) : ""} />
            </div>

            <textarea
              className="pv-note"
              rows={3}
              placeholder="Note / instruction for the office (optional)"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={1000}
            />

            {confirm ? (
              <div className="pv-confirm">
                <b>Set to {STATUS_LABELS[confirm]}?</b>
                <div className="pv-actions">
                  <button className={`btn ${confirm === STATUS.DECLINED ? "btn-danger" : "btn-primary"}`} disabled={busy} onClick={() => changeStatus(confirm)}>
                    {busy ? "Saving…" : "Yes, confirm"}
                  </button>
                  <button className="btn btn-ghost" onClick={() => setConfirm("")}>Cancel</button>
                </div>
              </div>
            ) : (
              <div className="pv-actions">
                <button className="btn btn-primary" disabled={open.status === STATUS.APPROVED} onClick={() => setConfirm(STATUS.APPROVED)}>✓ Approve</button>
                <button className="btn btn-danger" disabled={open.status === STATUS.DECLINED} onClick={() => setConfirm(STATUS.DECLINED)}>✕ Decline</button>
              </div>
            )}

            <button className="btn btn-ghost pv-wide" disabled={busy || !note.trim()} onClick={sendNote}>
              Send note to office
            </button>

            <label className="pv-more">
              Other status
              <select value="" onChange={(e) => e.target.value && setConfirm(e.target.value)}>
                <option value="">Change to…</option>
                {STATUS_ORDER.filter((s) => s !== open.status).map((s) => (
                  <option key={s} value={s}>{STATUS_LABELS[s]}</option>
                ))}
              </select>
            </label>

            {msg && <div className="alert" style={{ marginTop: 10 }}>{msg}</div>}
          </div>
        </div>
      )}
    </div>
  );
}
