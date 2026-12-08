import React, { useEffect, useRef } from "react";
import { sendReaction } from "../services/sessionService";
import "./Reactions.css";

const EMOJIS = [
  { emoji: "😂", label: "Rir" },
  { emoji: "💀", label: "Morri" },
  { emoji: "🔥", label: "Demais" },
  { emoji: "👏", label: "Aplaudir" },
];
const GAP_MS = 500;
const SHOW_MS = 2600;

/** Botões de reação da mesa. `name` aparece junto quando não há token para o emoji subir. */
export function ReactionBar({ sessionId, username, name }) {
  const last = useRef(0);
  const react = (emoji) => {
    if (Date.now() - last.current < GAP_MS) return;
    last.current = Date.now();
    sendReaction(sessionId, username, { emoji, name }).catch(console.error);
  };
  return (
    <div className="reaction-bar" role="group" aria-label="Reagir" onPointerDown={(e) => e.stopPropagation()}>
      {EMOJIS.map((r) => (
        <button key={r.emoji} type="button" title={r.label} aria-label={r.label} onClick={() => react(r.emoji)}>
          {r.emoji}
        </button>
      ))}
    </div>
  );
}

/** Token da pessoa que está à vista no mapa, se houver. */
function tokenBox(by) {
  const el = document.querySelector(`.map-token[data-player="${CSS.escape(by)}"]`);
  const stage = el?.closest(".map-stage")?.getBoundingClientRect();
  const box = el?.getBoundingClientRect();
  if (!box?.width) return null;
  const x = box.left + box.width / 2;
  return x > stage.left && x < stage.right && box.top > stage.top && box.top < stage.bottom ? { x, y: box.top } : null;
}

function float({ emoji, by, name }) {
  const at = tokenBox(by);
  const el = document.createElement("div");
  el.className = `reaction ${at ? "" : "reaction--loose"}`;
  el.setAttribute("aria-hidden", "true");
  el.append(emoji);
  if (at) Object.assign(el.style, { left: `${at.x}px`, top: `${at.y}px` });
  else {
    const label = document.createElement("small");
    label.textContent = name || by;
    el.append(label);
    el.style.left = `${30 + Math.random() * 40}%`;
  }
  document.body.append(el);
  setTimeout(() => el.remove(), SHOW_MS);
}

/** Faz subir os emojis que chegam. Os que já estavam na sessão ao entrar não contam. */
export function ReactionLayer({ reactions }) {
  const seen = useRef(null);
  useEffect(() => {
    const list = Object.values(reactions || {});
    const before = seen.current;
    seen.current = new Map(list.map((r) => [r.by, r.at]));
    if (before && document.visibilityState === "visible") list.filter((r) => r.at !== before.get(r.by)).forEach(float);
  }, [reactions]);
  return null;
}
