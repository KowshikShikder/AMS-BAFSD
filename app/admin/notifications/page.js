"use client";

import { useEffect, useState } from "react";
import { STATUS_LABELS } from "@/lib/constants";
import { formatWhen } from "@/lib/fieldLabels";

// Principal activity (status changes + notes) for the owner
export default function NotificationsPage() {
  const [items, setItems] = useState(null);
  const [error, setError] = useState("");

  async function load() {
    const res = await fetch("/api/notifications");
    const d = await res.json();
    if (!res.ok) return setError(d.error || "Failed");
    setItems(d.items);
  }
  useEffect(() => {
    load();
  }, []);

  async function markAll() {
    await fetch("/api/notifications", { method: "PATCH" });
    load();
  }

  return (
    <div>
      <span className="eyebrow">Alerts</span>
      <h1 className="page-title">Notifications</h1>
      <div style={{ marginBottom: 12 }}>
        <button className="btn btn-ghost btn-sm" onClick={markAll}>Mark all as read</button>
      </div>
      {error && <div className="alert alert-error">{error}</div>}
      {!items && !error && <p className="text-muted">Loading…</p>}
      {items && items.length === 0 && <p className="text-muted">Nothing yet.</p>}
      {items && items.map((n) => (
        <div key={n._id} className={`notif ${n.read ? "" : "notif--new"}`}>
          <div>
            <b>{n.byName}</b>{" "}
            {n.type === "STATUS" ? (
              <>changed status: {STATUS_LABELS[n.from] || n.from} → <b>{STATUS_LABELS[n.to] || n.to}</b></>
            ) : (
              <>left a note</>
            )}
          </div>
          <div>
            {n.applicantName} · Serial <span className="mono">{n.appSl}</span>{" "}
            <a href={`/admin/dashboard?open=${n.application}`}>Open</a>
          </div>
          {n.text && <div className="notif__text">“{n.text}”</div>}
          <small className="text-muted">{formatWhen(n.createdAt)}</small>
        </div>
      ))}
    </div>
  );
}
