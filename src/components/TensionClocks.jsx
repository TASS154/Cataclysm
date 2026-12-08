import React from "react";
import { applyClocks } from "../services/clockService";
import { updateRoundTracker } from "../services/sessionService";
import { normalizeRoundTracker } from "../utils/roundTracker";
import { isClock } from "../utils/clocks";
import { notifyError } from "../ui/feedback";
import "./TensionClocks.css";

const point = (turn, r) => `${(50 + r * Math.sin(turn * 2 * Math.PI)).toFixed(2)} ${(50 - r * Math.cos(turn * 2 * Math.PI)).toFixed(2)}`;

/** Círculo em fatias, com as primeiras cheias. */
export function ClockFace({ segments, filled }) {
  return (
    <svg className="clock-face" viewBox="0 0 100 100" aria-hidden="true">
      {Array.from({ length: segments }, (_, i) => (
        <path key={i} className={i < filled ? "is-filled" : ""} d={`M50 50L${point(i / segments, 46)}A46 46 0 0 1 ${point((i + 1) / segments, 46)}Z`} />
      ))}
    </svg>
  );
}

/** Relógios de tensão sobre o mapa. O mestre vê todos e clica para encher uma parte. */
export default function TensionClocks({ session, isGM }) {
  const tracker = normalizeRoundTracker(session.roundTracker);
  const clocks = tracker.reminders.filter((r) => isClock(r) && (isGM || r.visibility === "all"));
  if (!clocks.length) return null;
  const fill = (clock) =>
    updateRoundTracker(session.id, applyClocks(tracker, (r) => r.id === clock.id, 1)).catch((err) => notifyError("Não foi possível mudar: " + err.message));
  return (
    <ul className="clocks" onPointerDown={(e) => e.stopPropagation()}>
      {clocks.map((c) => {
        const body = (
          <>
            <ClockFace segments={c.segments} filled={c.filled} />
            <span>
              {c.text}
              {isGM && c.visibility !== "all" && <small>só você vê</small>}
            </span>
          </>
        );
        const label = `${c.text}: ${c.filled} de ${c.segments}`;
        return (
          <li key={c.id} className={c.fired ? "is-full" : ""}>
            {isGM ? (
              <button type="button" aria-label={`${label}. Encher uma parte`} title="Encher uma parte" disabled={c.fired} onClick={() => fill(c)}>
                {body}
              </button>
            ) : (
              <div role="img" aria-label={label}>
                {body}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
