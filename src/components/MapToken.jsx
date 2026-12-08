import React, { useState } from "react";
import { VitalBar } from "./VitalsStrip";
import { tokenConditions } from "../utils/conditions";

const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

/** Token do mapa. `player` é o dono, quando é de um jogador. `health` é { value, max } ou null quando este usuário não pode ver a vida. */
export default function MapToken({ token, x, y, cell, draggable, dragging, active, health, effects = [], player, onPointerDown, onMenu, onStep }) {
  const [brokenImage, setBrokenImage] = useState("");
  const w = Math.max(1, Number(token.width) || 1);
  const h = Math.max(1, Number(token.height) || 1);
  const name = token.characterName || "?";
  const conditions = tokenConditions(token);
  const down = health && health.max > 0 && health.value <= 0;
  return (
    <div
      className={`map-token ${draggable ? "map-token--draggable" : ""} ${dragging ? "map-token--dragging" : ""} ${
        active ? "map-token--active" : ""
      } ${down ? "map-token--down" : ""}`}
      style={{ width: cell * w, height: cell * h, transform: `translate(${x * cell}px, ${y * cell}px)` }}
      data-player={player}
      role="button"
      tabIndex={0}
      aria-label={`${name}, coluna ${x + 1}, linha ${y + 1}${active ? ", turno atual" : ""}${
        conditions.length ? `, ${conditions.map((c) => c.label).join(", ")}` : ""
      }`}
      onPointerDown={onPointerDown}
      onContextMenu={(e) => {
        e.preventDefault();
        onMenu(e.clientX, e.clientY);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          const rect = e.currentTarget.getBoundingClientRect();
          onMenu(rect.right, rect.top);
        } else if (draggable && ARROWS[e.key]) {
          e.preventDefault();
          onStep(...ARROWS[e.key]);
        }
      }}
    >
      <div className="map-token-disc" style={{ "--token": token.color || "#6b7280", fontSize: cell * Math.min(w, h) * 0.34 }}>
        {token.image && token.image !== brokenImage ? (
          <img src={token.image} alt="" draggable={false} onError={() => setBrokenImage(token.image)} />
        ) : (
          name.slice(0, 2)
        )}
      </div>
      {health && health.max > 0 && (
        <VitalBar compact label={`Vida de ${name}`} color="bar-red" value={health.value} max={health.max} />
      )}
      {(conditions.length > 0 || effects.length > 0) && (
        <span className="map-token-badges" aria-hidden="true">
          {conditions.slice(0, 4).map((c) => (
            <i key={c.id} title={c.label}>
              {c.icon}
            </i>
          ))}
          {conditions.length > 4 && <i>+{conditions.length - 4}</i>}
          {effects.length > 0 && <i title={effects.map((e) => e.name).join(", ")}>✦{effects.length}</i>}
        </span>
      )}
      <span className="map-token-name">{name}</span>
    </div>
  );
}
