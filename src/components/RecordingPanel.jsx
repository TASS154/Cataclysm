import React, { useEffect, useState } from "react";
import { deleteRecording, subscribeTracks } from "../services/recordingService";
import { updateSession } from "../services/sessionService";
import { confirmDialog, notifyError, toast } from "../ui/feedback";

const fileName = (session) =>
  `${String(session.name || "sessao").replace(/[^\p{L}\p{N}]+/gu, "-")}-${new Date().toISOString().slice(0, 10)}.mp3`;

/** Controles do mestre: gravar a mesa, baixar o arquivo único e apagar do site. */
export default function RecordingPanel({ session }) {
  const [tracks, setTracks] = useState([]);
  const [progress, setProgress] = useState(null); // 0 a 1 enquanto junta
  const active = !!session.recording?.active;

  useEffect(() => subscribeTracks(session.id, setTracks), [session.id]);

  const start = () =>
    updateSession(session.id, { recording: { id: String(Date.now()), active: true }, recordingPending: true }).catch((err) =>
      notifyError("Não foi possível iniciar: " + err.message)
    );
  const stop = () =>
    updateSession(session.id, { recording: { ...session.recording, active: false } }).catch((err) =>
      notifyError("Não foi possível parar: " + err.message)
    );

  const sending = tracks.filter((t) => t.active);
  const hasAudio = tracks.some((t) => t.starts?.length);

  const download = async () => {
    if (sending.length) {
      const ok = await confirmDialog("Ainda falta áudio de alguém", {
        message: `${[...new Set(sending.map((t) => t.name))].join(", ")} ainda não terminou de enviar, ou fechou a página no meio. Espere um instante ou junte só o que já chegou.`,
        confirmLabel: "Juntar o que chegou",
      });
      if (!ok) return;
    }
    setProgress(0);
    try {
      const { mixRecording } = await import("../recording/mixdown");
      const { blob, failed } = await mixRecording(session.id, tracks, setProgress);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName(session);
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      if (failed) notifyError(`Arquivo pronto, mas ${failed} trecho(s) não puderam ser lidos.`);
      else toast("Arquivo pronto. Confira e depois apague a gravação do site para liberar espaço.", "success", { duration: 9000 });
    } catch (err) {
      console.error(err);
      notifyError("Não foi possível juntar a gravação: " + err.message);
    } finally {
      setProgress(null);
    }
  };

  const remove = async () => {
    const ok = await confirmDialog("Apagar a gravação do site?", {
      message: "O áudio de todos será apagado e não dá para desfazer. Confira antes se o arquivo que você baixou abre.",
      confirmLabel: "Apagar gravação",
      danger: true,
    });
    if (!ok) return;
    try {
      await deleteRecording(session.id);
      await updateSession(session.id, { recordingPending: false });
      toast("Gravação apagada do site.", "success");
    } catch (err) {
      notifyError("Não foi possível apagar: " + err.message);
    }
  };

  return (
    <section className="session-gm-block">
      <h4>Gravação da mesa</h4>
      <p className="muted small">Cada pessoa aceita e grava do próprio aparelho. No fim, você baixa um arquivo só.</p>
      <button type="button" className={`${active ? "btn-danger" : "btn-primary"} small fullwidth`} onClick={active ? stop : start} disabled={progress !== null}>
        {active ? "Parar gravação" : "Gravar a mesa"}
      </button>
      {tracks.length > 0 && (
        <ul className="session-media-list">
          {tracks.map((t) => (
            <li key={t.id}>
              <span>{t.name}</span>
              <small className="muted">{t.active ? (active ? "gravando" : "enviando…") : `${t.starts?.length || 0} min`}</small>
            </li>
          ))}
        </ul>
      )}
      {!active && hasAudio && (
        <>
          <button type="button" className="btn-primary small fullwidth" onClick={download} disabled={progress !== null}>
            {progress === null ? "Baixar arquivo único (MP3)" : `Juntando as vozes… ${Math.round(progress * 100)}%`}
          </button>
          <button type="button" className="btn-outline small fullwidth" style={{ marginTop: 6 }} onClick={remove} disabled={progress !== null}>
            Apagar do site
          </button>
        </>
      )}
    </section>
  );
}
