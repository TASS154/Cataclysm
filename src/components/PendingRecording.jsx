import React, { useEffect, useState, useSyncExternalStore } from "react";
import { archiveSession, getArchiveState, subscribeArchive } from "../recording/archive";
import { deleteRecording, subscribeTracks } from "../services/recordingService";
import { updateSession } from "../services/sessionService";
import { confirmDialog, notifyError, toast } from "../ui/feedback";

/** Vozes de uma sessão que ainda não viraram um arquivo: quem falta enviar, andamento e ações do mestre. */
export default function PendingRecording({ session, username }) {
  const [tracks, setTracks] = useState([]);
  const job = useSyncExternalStore(subscribeArchive, getArchiveState)[session.id];
  const active = !!session.recording?.active;
  useEffect(() => subscribeTracks(session.id, setTracks), [session.id]);

  const sending = tracks.filter((t) => t.active);
  const keep = async () => {
    if (sending.length) {
      const ok = await confirmDialog("Ainda falta áudio de alguém", {
        message: `${[...new Set(sending.map((t) => t.name))].join(", ")} ainda não terminou de enviar, ou fechou a página no meio. O que chegar depois não entra no arquivo.`,
        confirmLabel: "Juntar o que chegou",
      });
      if (!ok) return;
    }
    try {
      const result = await archiveSession(username, session);
      if (result?.empty) toast("Não havia áudio para guardar.");
      else if (result?.failed) notifyError(`Gravação guardada, mas ${result.failed} trecho(s) não puderam ser lidos.`);
      else if (result) toast("Gravação baixada neste aparelho e guardada na sua conta.", "success");
    } catch (err) {
      console.error(err);
      notifyError("Não foi possível guardar a gravação: " + err.message);
    }
  };

  const discard = async () => {
    const ok = await confirmDialog("Descartar estas vozes?", {
      message: session.recording?.kept
        ? "O MP3 já guardado continua em Gravações. As vozes separadas serão apagadas, e não dá para desfazer."
        : "Elas ainda não foram guardadas num arquivo. Não dá para desfazer.",
      confirmLabel: "Descartar",
      danger: true,
    });
    if (!ok) return;
    try {
      await deleteRecording(session.id);
      await updateSession(session.id, { recordingPending: false });
    } catch (err) {
      notifyError("Não foi possível apagar: " + err.message);
    }
  };

  return (
    <>
      {tracks.length > 0 && (
        <ul className="session-media-list">
          {tracks.map((t) => (
            <li key={t.id}>
              <span>{t.name}</span>
              <small className="muted">{t.active ? (active ? "gravando" : "enviando…") : "enviado"}</small>
            </li>
          ))}
        </ul>
      )}
      {job && (
        <p className="muted small" role="status">
          {job.stage === "mix" ? "Juntando as vozes" : "Guardando na sua conta"}… {Math.round(job.progress * 100)}%. Não feche o site.
        </p>
      )}
      {!active && !job && tracks.length > 0 && (
        <>
          {session.recording?.kept && (
            <p className="muted small">Parte do áudio não pôde ser lida naquele navegador. Tente de novo no Chrome ou no Edge, no computador.</p>
          )}
          <div className="card-actions">
            <button type="button" className="btn-primary small" onClick={keep}>
              Juntar e guardar agora
            </button>
            <button type="button" className="btn-outline small" onClick={discard}>
              Descartar
            </button>
          </div>
        </>
      )}
    </>
  );
}
