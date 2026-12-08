import React, { useCallback, useEffect, useRef, useState } from "react";
import { closeTrack, openTrack, saveChunk } from "../services/recordingService";
import { VoiceRecorder, canRecord } from "../recording/voiceRecorder";
import { notifyError, toast } from "../ui/feedback";

const REASONS = {
  NotAllowedError: "O navegador não liberou o microfone. Libere nas permissões do site e tente de novo.",
  NotFoundError: "Nenhum microfone encontrado neste aparelho.",
  NotReadableError: "Outro aplicativo está usando o microfone.",
};

/** A aba que já aceitou volta a gravar sozinha se o celular recarregar a página. */
const ACCEPTED_KEY = "rpgRecordingAccepted";

const openMic = () =>
  navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
  });

/**
 * Grava a voz deste aparelho enquanto o mestre grava a mesa.
 * Nada é gravado sem a pessoa aceitar aqui e no pedido do navegador.
 */
export default function SessionRecorder({ sessionId, session, username, name }) {
  const recordingId = session?.recording?.active ? session.recording.id : "";
  const [declined, setDeclined] = useState("");
  const [state, setState] = useState("off"); // "off" | "starting" | "on" | "sending"
  const [muted, setMuted] = useState(false);
  const recorderRef = useRef(null);
  const resumingRef = useRef(false);
  const wantedRef = useRef("");
  const acceptedValue = `${username}:${recordingId}`;

  useEffect(() => {
    wantedRef.current = recordingId;
    return () => {
      wantedRef.current = "";
    };
  }, [recordingId]);

  const stop = useCallback(() => {
    const recorder = recorderRef.current;
    if (!recorder) return;
    recorderRef.current = null;
    setState("sending");
    recorder.stop().then(() => {
      setState((s) => (s === "sending" ? "off" : s));
      if (recorder.lost) toast("O mestre já tinha fechado o arquivo. O fim da sua gravação não entrou.");
    });
  }, []);

  const watchMic = (stream) => {
    const mic = stream.getAudioTracks()[0];
    setMuted(mic.muted);
    mic.onmute = () => setMuted(true);
    mic.onunmute = () => setMuted(false);
    mic.onended = () => recoverRef.current();
  };

  /** Reabre o microfone que o celular desligou. Em segundo plano, espera a pessoa voltar. */
  const recover = async () => {
    const recorder = recorderRef.current;
    if (!recorder || resumingRef.current || document.visibilityState !== "visible") return;
    resumingRef.current = true;
    try {
      const stream = await openMic();
      if (recorderRef.current !== recorder) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      watchMic(stream);
      recorder.resume(stream);
    } catch (err) {
      console.error(err);
      notifyError(`Sua gravação parou. ${REASONS[err.name] || err.message}`);
      if (recorderRef.current === recorder) {
        sessionStorage.removeItem(ACCEPTED_KEY);
        stop();
      }
    } finally {
      resumingRef.current = false;
    }
  };
  const recoverRef = useRef(recover);
  recoverRef.current = recover;

  const start = async () => {
    const id = recordingId;
    setState("starting");
    let stream;
    try {
      stream = await openMic();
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
      recorder.done.then(() => !recorder.lost && closeTrack(sessionId, track.id)).catch(console.warn);
      recorderRef.current = recorder;
      watchMic(stream);
      recorder.start();
      sessionStorage.setItem(ACCEPTED_KEY, acceptedValue);
      setState("on");
      setDeclined("");
    } catch (err) {
      console.error(err);
      sessionStorage.removeItem(ACCEPTED_KEY);
      stream?.getTracks().forEach((t) => t.stop());
      setState("off");
      notifyError(REASONS[err.name] || "Não foi possível gravar: " + err.message);
    }
  };
  const startRef = useRef(start);
  startRef.current = start;

  useEffect(() => {
    if (recordingId && !recorderRef.current && sessionStorage.getItem(ACCEPTED_KEY) === acceptedValue) startRef.current();
  }, [recordingId, acceptedValue]);

  useEffect(() => {
    if (recordingId || !recorderRef.current) return;
    stop();
    toast("O mestre encerrou a gravação.");
  }, [recordingId, stop]);

  useEffect(
    () => () => {
      recorderRef.current?.stop();
      recorderRef.current = null;
    },
    []
  );

  useEffect(() => {
    if (state !== "on" && state !== "sending") return;
    const warn = (e) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [state]);

  useEffect(() => {
    if (state !== "on") return;
    let lock = null;
    let check;
    const onVisibility = () => {
      clearTimeout(check);
      if (document.visibilityState !== "visible") {
        recorderRef.current?.cut();
        return;
      }
      // Com o site na frente, a tela não apaga sozinha.
      navigator.wakeLock?.request("screen").then((l) => (lock = l), () => {});
      // Dá um instante para o celular religar o microfone por conta própria.
      check = setTimeout(() => {
        const recorder = recorderRef.current;
        if (recorder && (recorder.isStalled() || recorder.stream.getAudioTracks()[0]?.muted)) recoverRef.current();
      }, 2500);
    };
    onVisibility();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      clearTimeout(check);
      document.removeEventListener("visibilitychange", onVisibility);
      lock?.release().catch(() => {});
    };
  }, [state]);

  if (state === "sending") {
    return (
      <div className="session-rec" role="status">
        <i aria-hidden="true" />
        Enviando sua voz. Não feche ainda
      </div>
    );
  }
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
            sessionStorage.removeItem(ACCEPTED_KEY);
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
              ? "Se você aceitar, a sua voz é gravada neste aparelho e enviada ao mestre, que junta todas num arquivo para resumir a sessão. Pode usar outros apps, mas não feche o site nem bloqueie a tela. Dá para parar quando quiser."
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
