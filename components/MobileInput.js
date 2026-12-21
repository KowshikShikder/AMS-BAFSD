"use client";

import { normalizeMobile } from "@/lib/textUtils";

// Mobile field with Bangladesh validation (01XXXXXXXXX, operators 013–019).
// Shows the reason under the field (red) once the user leaves it. This is a
// warning, not a block — the form asks for a second confirmation to save.
export default function MobileInput({ id = "phone", value, onChange, onBlur, touched, label = "Mobile Number" }) {
  const m = normalizeMobile(value);
  const bad = !!touched && !m.empty && !m.valid;
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="tel"
        inputMode="tel"
        placeholder="01XXXXXXXXX"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
        className={bad ? "input-error" : ""}
        aria-invalid={bad}
      />
      {bad && <small className="field-warn">⚠ {m.reason}</small>}
      {touched && m.valid && m.value !== String(value).trim() && (
        <small className="text-muted">Will be saved as {m.value}</small>
      )}
    </div>
  );
}
