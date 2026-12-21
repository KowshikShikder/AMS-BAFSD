"use client";

import { useEffect, useState } from "react";
import { formatHistoryLine } from "@/lib/fieldLabels";

// Per-record edit history, newest first. Read-only.
export default function HistoryPanel({ applicationId, onClose }) {
  const [items, setItems] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    fetch(`/api/applications/${applicationId}/history`)
      .then((r) => r.json().then((d) => ({ ok: r.ok, d })))
      .then(({ ok, d }) => {
        if (!live) return;
        if (!ok) setError(d.error || "Failed to load history");
        else setItems(d.history || []);
      })
      .catch(() => live && setError("Failed to load history"));
    return () => {
      live = false;
    };
  }, [applicationId]);

  return (
    <section className="dm-card">
      <h3 style={{ display: "flex", justifyContent: "space-between" }}>
        History
        <button className="icon-btn" onClick={onClose}>Close</button>
      </h3>
      {error && <div className="alert alert-error">{error}</div>}
      {!items && !error && <p className="text-muted">Loading…</p>}
      {items && items.length === 0 && (
        <p className="text-muted">No history before this update</p>
      )}
      {items && items.length > 0 && (
        <ul className="history-list">
          {items.map((h) => (
            <li key={h._id}>{formatHistoryLine(h)}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
