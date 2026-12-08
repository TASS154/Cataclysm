import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { deleteSessionFully, openShelvedSession, shelveSession, updateSession } from "../services/sessionService";
import { confirmDialog, notifyError } from "../ui/feedback";

const day = (ms) => new Date(ms).toLocaleDateString("pt-BR");

function status(session) {
  if (!session.shelved) return "Aberta para os jogadores";
  if (session.used) return `Engavetada, jogada em ${day(session.openedAt || session.shelvedAt)}`;
  return "Planejada, ainda não usada";
}

/** Sessões do mestre, com abrir, engavetar, mudar de campanha e apagar. */
export default function SessionCards({ sessions, campaigns, onChanged }) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);

  const run = async (action) => {
    setBusy(true);
    try {
      await action();
      onChanged();
    } catch (err) {
      notifyError("Não foi possível concluir: " + err.message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (session) => {
    const ok = await confirmDialog(`Apagar "${session.name}"?`, {
      message: `Mapas, tokens e rolagens desta sessão serão apagados${
        session.recordingPending ? ", e a gravação que ainda não foi guardada também" : ""
      }. Não dá para desfazer. O diário e as fichas continuam.`,
      confirmLabel: "Apagar sessão",
      danger: true,
    });
    if (ok) await run(() => deleteSessionFully(session.id));
  };

  return (
    <ul className="card-list">
      {sessions.map((s) => (
        <li key={s.id} className="card">
          <div className="card-head">
            <strong>{s.name}</strong>
            <small>{status(s)}</small>
            <small>{(s.mapSequence || []).length} cenas</small>
          </div>
          <div className="card-actions">
            <button type="button" className={s.shelved ? "btn-outline" : "btn-primary"} onClick={() => navigate(`/session/${s.id}`)}>
              {s.shelved ? "Preparar" : "Entrar"}
            </button>
            {s.shelved ? (
              <button
                type="button"
                className="btn-primary"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    await openShelvedSession(s.id);
                    navigate(`/session/${s.id}`);
                  })
                }
              >
                Abrir para os jogadores
              </button>
            ) : (
              <button type="button" className="btn-outline" disabled={busy} onClick={() => run(() => shelveSession(s))}>
                Engavetar
              </button>
            )}
            <select
              className="input-login"
              aria-label={`Campanha de ${s.name}`}
              value={campaigns.some((c) => c.id === s.campaignId) ? s.campaignId : ""}
              disabled={busy}
              onChange={(e) => run(() => updateSession(s.id, { campaignId: e.target.value }))}
            >
              <option value="">Sem campanha</option>
              {campaigns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <button type="button" className="btn-danger" disabled={busy} onClick={() => remove(s)}>
              Apagar
            </button>
          </div>
        </li>
      ))}
    </ul>
  );
}
