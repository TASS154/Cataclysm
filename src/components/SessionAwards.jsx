import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { closeSession, updateSession } from "../services/sessionService";
import { notifyError } from "../ui/feedback";
import "./SessionAwards.css";

/**
 * Prêmios do fim da sessão. A lista fica guardada aqui, porque a sessão pode ser
 * apagada enquanto os jogadores ainda estão olhando.
 */
export default function SessionAwards({ session, username, onLeave }) {
  const [shown, setShown] = useState(null);
  const [busy, setBusy] = useState(false);
  const seen = useRef(0);
  const awards = session?.awards;
  const open = !!session && !session.shelved;

  useEffect(() => {
    if (awards?.at && awards.at !== seen.current) {
      seen.current = awards.at;
      setShown({ ...awards, session });
    } else if (open && !awards) setShown(null); // o mestre voltou para a sessão
  }, [awards, open, session]);

  if (!shown) return null;
  const isGM = shown.session.gmUsername === username;

  const finish = async () => {
    setBusy(true);
    try {
      await closeSession(shown.session);
      onLeave();
    } catch (err) {
      notifyError("Erro ao terminar sessão: " + err.message);
      setBusy(false);
    }
  };
  const goBack = () => updateSession(shown.session.id, { awards: null }).catch((err) => notifyError(err.message));

  return createPortal(
    <div className="awards" role="dialog" aria-modal="true" aria-labelledby="awards-title">
      <div>
        <h2 id="awards-title">Prêmios da sessão</h2>
        <p>{shown.session.name}</p>
        <ul>
          {shown.list.map((a, i) => (
            <li key={a.id} style={{ animationDelay: `${0.3 + i * 0.45}s` }}>
              <i aria-hidden="true">{a.icon}</i>
              <span>
                <small>{a.title}</small>
                <strong>{a.who.join(" e ")}</strong>
                <small>{a.detail}</small>
              </span>
            </li>
          ))}
        </ul>
        {isGM ? (
          <div className="awards-actions">
            <button type="button" className="btn-primary" disabled={busy} onClick={finish}>
              {busy ? "Encerrando…" : "Encerrar a sessão"}
            </button>
            <button type="button" className="btn-outline" disabled={busy} onClick={goBack}>
              Voltar para a sessão
            </button>
          </div>
        ) : (
          <button type="button" className="btn-primary" onClick={() => setShown(null)}>
            Fechar
          </button>
        )}
      </div>
    </div>,
    document.body
  );
}
