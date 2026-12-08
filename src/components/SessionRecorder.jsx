import React, { useCallback, useEffect, useRef, useState } from "react";
import { closeTrack, openTrack, saveChunk } from "../services/recordingService";
import { VoiceRecorder, canRecord } from "../recording/voiceRecorder";
import { notifyError, toast } from "../ui/feedback";

const REASONS = {
  NotAllowedError: "O navegador não liberou o microfone. Libere nas permissões do site e tente de novo.",
  NotFoundError: "Nenhum microfone encontrado neste aparelho.",
  NotReadableError: "Outro aplicativo está usando o microfone.",
};

/**
 * Grava a voz deste aparelho enquanto o mestre grava a mesa.
 * Nada é gravado sem a pessoa aceitar aqui e no pedido do navegador.
 */
export default function SessionRecorder({ sessionId, session, username, name }) {
  const recordingId = session?.recording?.active ? session.recording.id : "";
  const [declined, setDeclined] = useState("");
  const [state, setState] = useState("off"); // "off" | "starting" | "on"
  const [muted, setMuted] = useState(false);
  const recorderRef = useRef(null);
  const wantedRef = useRef(recordingId);
  wantedRef.current = recordingId;

  const stop = useCallback(() => {
    recorderRef.current?.stop();
    recorderRef.current = null;
    setState("off");
  }, []);

  const start = async () => {
    const id = recordingId;
    setState("starting");
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
      });
      const track = await openTrack(sessionId, { username, name });
      // O mestre pode ter parado enquanto a pessoa respondia ao navegador.
      if (wantedRef.current !== id) {
        stream.getTracks().forEach((t) => t.stop());
        closeTrack(sessionId, track.id).catch(console.warn);
        setState("off");
        return;
      }
      const recorder = new VoiceRecorder({
        stream,
        upload: (at, data) => saveChunk(sessionId, track.id, at + track.clockOffset, data),
      });
      const mic = stream.getAudioTracks()[0];
      setMuted(mic.muted);
      mic.onmute = () => setMuted(true);
      mic.onunmute = () => setMuted(false);
      mic.onended = () => {
        if (recorderRef.current !== recorder) return;
        notifyError("O microfone foi desligado e a sua gravação parou.");
        stop();
      };
      recorder.done.then(() => closeTrack(sessionId, track.id)).catch(console.warn);
      recorderRef.current = recorder;
      recorder.start();
      setState("on");
      setDeclined("");
    } catch (err) {
      console.error(err);
      stream?.getTracks().forEach((t) => t.stop());
      setState("off");
      notifyError(REASONS[err.name] || "Não foi possível gravar: " + err.message);
    }
  };

  useEffect(() => {
    if (recordingId || !recorderRef.current) return;
    stop();
    toast("O mestre encerrou a gravação.");
  }, [recordingId, stop]);

  useEffect(() => () => recorderRef.current?.stop(), []);

  // Tela apagada interrompe o microfone no celular.
  useEffect(() => {
    if (state !== "on") return;
    let lock = null;
    const hold = () => {
      if (document.visibilityState !== "visible") return;
      navigator.wakeLock?.request("screen").then((l) => (lock = l), () => {});
    };
    const warn = (e) => e.preventDefault();
    hold();
    document.addEventListener("visibilitychange", hold);
    window.addEventListener("beforeunload", warn);
    return () => {
      document.removeEventListener("visibilitychange", hold);
      window.removeEventListener("beforeunload", warn);
      lock?.release().catch(() => {});
    };
  }, [state]);

  if (!recordingId) return null;
  if (state === "on") {
    return (
      <div className="session-rec session-rec--on" role="status">
        <i aria-hidden="true" />
        {muted ? "Microfone em uso por outro app" : "Gravando sua voz"}
        <button
          type="button"
          className="link-btn"
          onClick={() => {
            stop();
            setDeclined(recordingId);
          }}
        >
          Parar
        </button>
      </div>
    );
  }
  if (declined === recordingId) {
    return (
      <div className="session-rec" role="status">
        <i aria-hidden="true" />
        Mesa sendo gravada, sem você
        <button type="button" className="link-btn" onClick={() => setDeclined("")}>
          Participar
        </button>
      </div>
    );
  }
  return (
    <div className="session-alerts session-alerts--rec">
      <div className="session-alert session-alert--pause" role="alertdialog" aria-label="Gravação da mesa">
        <span>
          <strong>O mestre está gravando a mesa</strong>
          <small>
            {canRecord()
              ? "Se você aceitar, a sua voz é gravada neste aparelho e enviada ao mestre, que junta todas num arquivo para resumir a sessão. Deixe esta tela aberta. Você pode parar quando quiser."
              : "Este navegador não consegue gravar. Abra o site no Chrome, Edge ou Safari atualizado."}
          </small>
        </span>
        {canRecord() && (
          <button type="button" className="btn-primary" disabled={state === "starting"} onClick={start}>
            {state === "starting" ? "Ligando…" : "Gravar minha voz"}
          </button>
        )}
        <button type="button" className="btn-outline" disabled={state === "starting"} onClick={() => setDeclined(recordingId)}>
          Não gravar
        </button>
      </div>
    </div>
  );
}
