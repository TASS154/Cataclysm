import React from "react";
import { useNavigate } from "react-router-dom";
import PendingRecording from "./PendingRecording";
import { useUser } from "../context/UserContext";
import { deviceId } from "../recording/archive";
import { updateSession } from "../services/sessionService";
import { notifyError } from "../ui/feedback";

/** Controles do mestre na sessão: gravar a mesa e acompanhar quem está gravando. */
export default function RecordingPanel({ session }) {
  const navigate = useNavigate();
  const { username } = useUser();
  const active = !!session.recording?.active;

  const start = () =>
    updateSession(session.id, {
      recording: { id: String(Date.now()), active: true, device: deviceId() },
      recordingPending: true,
    }).catch((err) => notifyError("Não foi possível iniciar: " + err.message));
  const stop = () =>
    updateSession(session.id, {
      recording: { ...session.recording, active: false, device: deviceId(), stoppedAt: Date.now() },
    }).catch((err) => notifyError("Não foi possível parar: " + err.message));

  return (
    <section className="session-gm-block">
      <h4>Gravação da mesa</h4>
      <p className="muted small">
        Cada pessoa aceita e grava do próprio aparelho. Ao parar, o arquivo com todas as vozes é baixado aqui e guardado na sua conta.
      </p>
      <button type="button" className={`${active ? "btn-danger" : "btn-primary"} small fullwidth`} onClick={active ? stop : start}>
        {active ? "Parar gravação" : "Gravar a mesa"}
      </button>
      <PendingRecording session={session} username={username} />
      <button type="button" className="link-btn" onClick={() => navigate("/gravacoes")}>
        Ver gravações guardadas
      </button>
    </section>
  );
}
