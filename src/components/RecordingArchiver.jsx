import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { archiveSession, deviceId } from "../recording/archive";
import { subscribePendingSessions, subscribeTracks } from "../services/recordingService";
import { notifyError, toast } from "../ui/feedback";

/** Quanto esperar por quem ainda não terminou de enviar, ou fechou a página no meio. */
const LATE_MS = 5 * 60000;
const SETTLE_MS = 3000;

function Waiting({ username, session }) {
  const navigate = useNavigate();
  const { id } = session;
  const recordingId = session.recording.id;

  useEffect(() => {
    const deadline = (session.recording.stoppedAt || Date.now()) + LATE_MS;
    let tried = false;
    let timer;
    const run = async () => {
      if (tried) return;
      tried = true;
      try {
        const result = await archiveSession(username, session);
        if (!result || result.empty) return;
        toast(
          result.failed
            ? `Gravação guardada, mas ${result.failed} trecho(s) não puderam ser lidos.`
            : "Gravação baixada neste aparelho e guardada na sua conta.",
          result.failed ? "error" : "success",
          { duration: 12000, action: { label: "Ver", onClick: () => navigate("/gravacoes") } }
        );
      } catch (err) {
        console.error(err);
        notifyError(`Não foi possível guardar a gravação: ${err.message}. Tente de novo em Gravações.`);
      }
    };
    const stop = subscribeTracks(id, (tracks) => {
      clearTimeout(timer);
      const late = tracks.some((t) => t.active);
      timer = setTimeout(run, Math.max(SETTLE_MS, late ? deadline - Date.now() : 0));
    });
    return () => {
      stop();
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só recomeça quando outra gravação para
  }, [id, recordingId, username]);
  return null;
}

/** Guarda sozinho as gravações encerradas neste aparelho, em qualquer tela e também na próxima visita. */
export default function RecordingArchiver({ username }) {
  const [sessions, setSessions] = useState([]);
  useEffect(() => subscribePendingSessions(username, setSessions), [username]);
  return (
    <>
      {sessions
        .filter((s) => s.recording && !s.recording.active && !s.recording.kept && s.recording.device === deviceId())
        .map((s) => (
          <Waiting key={`${s.id}-${s.recording.id}`} username={username} session={s} />
        ))}
    </>
  );
}
