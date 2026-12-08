import React, { useEffect, useRef, useState } from "react";
import { RESOURCES, resourceMax } from "../utils/rampageRules";

/** Barra com "rastro": ao perder valor, a parte perdida some devagar. */
export function VitalBar({ value, max, color, label, compact }) {
  const pct = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  const previous = useRef(value);
  const [change, setChange] = useState(null);

  useEffect(() => {
    const delta = value - previous.current;
    previous.current = value;
    if (!delta) return;
    setChange({ delta, key: Date.now() });
    const t = setTimeout(() => setChange(null), 1100);
    return () => clearTimeout(t);
  }, [value]);

  return (
    <div className={`vital ${compact ? "vital--compact" : ""} ${pct <= 0.25 ? "vital--low" : ""}`}>
      {!compact && (
        <div className="vital-text">
          <span>{label}</span>
          <strong>
            {value}
            <small>/{max}</small>
          </strong>
        </div>
      )}
      <div
        className="vital-track"
        role="meter"
        aria-label={label}
        aria-valuenow={value}
        aria-valuemin={0}
        aria-valuemax={max}
      >
        <div className="vital-ghost" style={{ transform: `scaleX(${pct})` }} />
        <div className={`vital-fill ${color}`} style={{ transform: `scaleX(${pct})` }} />
      </div>
      {change && !compact && (
        <span key={change.key} className={`vital-delta ${change.delta > 0 ? "vital-delta--up" : ""}`} aria-hidden="true">
          {change.delta > 0 ? `+${change.delta}` : change.delta}
        </span>
      )}
    </div>
  );
}

export default function VitalsStrip({ sheet }) {
  return (
    <div className="vitals">
      {RESOURCES.map((r) => (
        <VitalBar
          key={r.key}
          label={r.label}
          color={r.color}
          value={Number(sheet.bars?.[r.key]) || 0}
          max={Number(resourceMax(r, sheet)) || 0}
        />
      ))}
    </div>
  );
}
