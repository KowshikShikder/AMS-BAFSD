"use client";

import { useEffect, useState, useCallback } from "react";
import { AUDIT_ACTIONS, formatHistoryLine } from "@/lib/fieldLabels";

// Global read-only "Recent changes" (append-only audit log)
export default function ChangesPage() {
  const [items, setItems] = useState([]);
  const [users, setUsers] = useState([]);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [user, setUser] = useState("");
  const [action, setAction] = useState("");
  const [qid, setQid] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const qs = useCallback(() => {
    const p = new URLSearchParams();
    if (from) p.set("from", from);
    if (to) p.set("to", to);
    if (user) p.set("user", user);
    if (action) p.set("action", action);
    if (qid.trim()) p.set("q", qid.trim());
    return p;
  }, [from, to, user, action, qid]);

  useEffect(() => setPage(1), [from, to, user, action, qid]);

  useEffect(() => {
    let live = true;
    setLoading(true);
    const p = qs();
    p.set("page", String(page));
    fetch(`/api/audit?${p}`)
      .then((r) => r.json().then((d) => ({ ok: r.ok, d })))
      .then(({ ok, d }) => {
        if (!live) return;
        if (!ok) return setError(d.error || "Failed to load");
        setError("");
        setItems(d.items);
        setPages(d.pages);
        setTotal(d.total);
        setUsers(d.users || []);
      })
      .catch(() => live && setError("Failed to load"))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [qs, page]);

  const dl = (fmt) => {
    const p = qs();
    p.set("format", fmt);
    window.location.href = `/api/audit/export?${p}`;
  };

  return (
    <div>
      <span className="eyebrow">Audit</span>
      <h1 className="page-title">Recent changes</h1>
      <p className="page-subtitle">{total} change record(s). History cannot be edited or deleted.</p>

      <div className="toolbar">
        <label>From <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label>To <input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
        <select value={user} onChange={(e) => setUser(e.target.value)}>
          <option value="">All users</option>
          {users.map((u) => <option key={u} value={u}>{u}</option>)}
        </select>
        <select value={action} onChange={(e) => setAction(e.target.value)}>
          <option value="">All actions</option>
          {Object.entries(AUDIT_ACTIONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <input placeholder="Serial / Temp ID" value={qid} onChange={(e) => setQid(e.target.value)} />
        <div style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
          <button className="btn btn-ghost btn-sm" onClick={() => dl("xlsx")}>Download Excel</button>
          <button className="btn btn-ghost btn-sm" onClick={() => dl("csv")}>Download CSV</button>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      <div className="card card--pad">
        {loading ? (
          <p className="text-muted">Loading…</p>
        ) : items.length === 0 ? (
          <p className="text-muted">No changes recorded yet.</p>
        ) : (
          <ul className="history-list">
            {items.map((h) => (
              <li key={h._id}>
                <span className="mono">{h.appSl}</span> · {AUDIT_ACTIONS[h.action] || h.action} · {formatHistoryLine(h)}
              </li>
            ))}
          </ul>
        )}
      </div>

      {pages > 1 && (
        <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 10, marginTop: 16 }}>
          <button className="btn btn-ghost btn-sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>← Prev</button>
          <span className="text-muted" style={{ fontSize: 13 }}>Page {page} of {pages}</span>
          <button className="btn btn-ghost btn-sm" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>Next →</button>
        </div>
      )}
    </div>
  );
}
