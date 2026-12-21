"use client";

import { useState } from "react";
import { formatWhen } from "@/lib/fieldLabels";

// Shown BEFORE saving when a record with the same Name + Class + Mobile exists.
// "Save anyway" needs a second confirmation. Nothing is ever deleted or merged.
export default function DuplicateWarning({ duplicates, onCancel, onSaveAnyway, saving }) {
  const [sure, setSure] = useState(false);
  return (
    <div className="dup-box" role="alert">
      <strong>⚠ Possible duplicate — this applicant may already be saved</strong>
      {duplicates.map((d, i) =>
        d.restricted ? (
          <div className="dup-row" key={i}>
            A matching record was entered by another user on {formatWhen(d.createdAt)}.
          </div>
        ) : (
          <div className="dup-row" key={d._id}>
            <div>
              <b>{d.name}</b> · Class {d.class} · {d.phone}
            </div>
            <div className="text-muted" style={{ fontSize: 12.5 }}>
              Tracking ID {d.appSl} · {formatWhen(d.createdAt)}
            </div>
            <a className="btn btn-ghost btn-sm" href={`/admin/dashboard?open=${d._id}`} target="_blank" rel="noreferrer">
              Open existing record
            </a>
          </div>
        )
      )}
      {!sure ? (
        <div className="dup-actions">
          <button type="button" className="btn btn-primary" onClick={onCancel}>
            Cancel
          </button>
          {onSaveAnyway && (
            <button type="button" className="btn btn-ghost" onClick={() => setSure(true)}>
              Save anyway…
            </button>
          )}
        </div>
      ) : (
        <div className="dup-actions">
          <span>Are you sure? This will create a second record for the same applicant.</span>
          <button type="button" className="btn btn-danger" disabled={saving} onClick={onSaveAnyway}>
            {saving ? "Saving…" : "Yes, save anyway"}
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => setSure(false)}>
            Go back
          </button>
        </div>
      )}
    </div>
  );
}
