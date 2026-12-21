"use client";

import { useEffect, useState } from "react";
import { formatWhen } from "@/lib/fieldLabels";

// Lists existing duplicate groups (same type + class + mobile, similar name).
// Read-only: it never deletes or merges anything.
export default function DuplicatesPanel({ onOpen, onClose }) {
  const [groups, setGroups] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    fetch("/api/applications/duplicates")
      .then((r) => r.json().then((d) => ({ ok: r.ok, d })))
      .then(({ ok, d }) => {
        if (!live) return;
        if (ok) setGroups(d.groups || []);
        else setError(d.error || "Failed");
      })
      .catch(() => live && setError("Failed to load duplicates"));
    return () => {
      live = false;
    };
  }, []);

  return (
    <div className="card card--pad" style={{ marginBottom: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <strong>Duplicate records {groups ? `(${groups.length} group${groups.length === 1 ? "" : "s"})` : ""}</strong>
        <button className="btn btn-ghost btn-sm" onClick={onClose}>Close</button>
      </div>
      <p className="text-muted" style={{ fontSize: 12.5 }}>
        Same Name (similar) + Class + Mobile. Nothing is deleted automatically.
      </p>
      {error && <div className="alert alert-error">{error}</div>}
      {!groups && !error && <p className="text-muted">Checking…</p>}
      {groups && groups.length === 0 && <p className="text-muted">No duplicates found.</p>}
      {groups && groups.map((g, gi) => (
        <div className="dup-group" key={gi}>
          {(g.items || g).map((d) => (
            <div className="dup-row" key={d._id}>
              <span>
                <b>{d.name}</b> · Class {d.class} · {d.phone} · {d.appSl} · {formatWhen(d.createdAt)}
              </span>
              <button className="btn btn-ghost btn-sm" onClick={() => onOpen(d._id)}>Open</button>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
