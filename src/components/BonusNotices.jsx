import React from "react";

/** Avisos do que subiu na ficha (nível novo, escolha nova). Só o dono da ficha vê e fecha. */
export default function BonusNotices({ notices, isOwner, onDismiss }) {
  if (!isOwner || !Array.isArray(notices) || !notices.length) return null;
  return (
    <div className="panel bonus-notices" role="status">
      {notices.map((line) => (
        <div key={line}>{line}</div>
      ))}
      <button type="button" className="btn-secondary" onClick={onDismiss}>
        Entendi
      </button>
    </div>
  );
}
