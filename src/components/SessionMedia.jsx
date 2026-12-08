import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MusicPlayer } from "../audio/musicPlayer";
import { useLibraryUrl } from "../hooks/useGmLibrary";
import { updateSession } from "../services/sessionService";
import { nextTrackId, startTrack } from "../utils/scenes";
import { notifyError } from "../ui/feedback";

const VOLUME_KEY = "sessionVolume";
const EFFECT_MAX_AGE = 15000;

/** Som da mesa neste aparelho, de 0 a 1. */
const readVolume = () => {
  const saved = Number(localStorage.getItem(VOLUME_KEY) ?? 0.8);
  return Number.isFinite(saved) ? Math.max(0, Math.min(1, saved)) : 0.8;
};

/** Imagem que o mestre mostra para todos; cada um pode fechar a sua. */
function Handout({ handout, owner }) {
  const url = useLibraryUrl(owner, "images", handout?.imageId);
  const [closedAt, setClosedAt] = useState(0);
  const at = handout?.at || 0;
  const open = !!url && closedAt !== at;

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && setClosedAt(at);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, at]);

  if (!open) return null;
  return (
    <div className="session-handout-overlay" onClick={() => setClosedAt(at)}>
      <img src={url} alt="Imagem mostrada pelo mestre" className="session-handout-img" />
      <button type="button" className="btn-outline session-handout-close">
        Fechar
      </button>
    </div>
  );
}

/** Lembrete que o mestre marcou para todos. */
function PublicReminder({ reminder }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!reminder?.text || Date.now() - reminder.at > 8000) return;
    setVisible(true);
    const timer = setTimeout(() => setVisible(false), 8000);
    return () => clearTimeout(timer);
  }, [reminder?.at, reminder?.text]);
  if (!visible) return null;
  return (
    <div className="session-public-reminder" key={reminder.at}>
      🔔 {reminder.text}
    </div>
  );
}

/** Trilha, efeitos sonoros, imagens e lembretes da sessão. Vale em qualquer tela dela. */
export default function SessionMedia({ session, isGM }) {
  const owner = session?.gmUsername;
  const music = session?.paused ? null : session?.music;
  const musicUrl = useLibraryUrl(owner, "sounds", music?.soundId);
  const effect = session?.soundEffect;
  const effectUrl = useLibraryUrl(owner, "sounds", effect?.soundId);
  const [volume, setVolume] = useState(readVolume);
  const [blocked, setBlocked] = useState(false);
  const playerRef = useRef(null);
  const endedRef = useRef(null);
  const lastEffect = useRef(0);

  // Só o mestre passa para a próxima trilha, para ela não avançar uma vez por aparelho.
  endedRef.current = (key) => {
    if (!isGM || !session?.music || key !== `${session.music.soundId}:${session.music.at}`) return;
    const scene = session.mapSequence?.[Number(session.currentMapIndex) || 0];
    const next = session.music.mode === "next" ? nextTrackId(scene?.soundIds, session.music.soundId) : "";
    updateSession(session.id, { music: next ? startTrack(next, "next", session.music) : null }).catch((err) => notifyError(err.message));
  };

  useEffect(() => {
    const player = new MusicPlayer({ onEnded: (key) => endedRef.current(key), onBlocked: setBlocked });
    playerRef.current = player;
    return () => player.destroy();
  }, []);

  const master = volume * (music?.volume ?? 0.6);
  useEffect(() => playerRef.current.setVolume(master), [master]);

  const musicId = music?.soundId;
  const musicAt = music?.at;
  const loop = music?.mode === "loop";
  useEffect(() => {
    if (!musicId) playerRef.current.play(null);
    else if (musicUrl) playerRef.current.play({ key: `${musicId}:${musicAt}`, url: musicUrl, loop, startedAt: musicAt });
  }, [musicId, musicAt, musicUrl, loop]);

  const effectAt = effect?.at || 0;
  useEffect(() => {
    if (!effectUrl || effectAt <= lastEffect.current) return;
    lastEffect.current = effectAt;
    if (Date.now() - effectAt > EFFECT_MAX_AGE) return;
    const audio = new Audio(effectUrl);
    audio.volume = readVolume();
    audio.play().catch((err) => err.name === "NotAllowedError" && setBlocked(true));
  }, [effectUrl, effectAt]);

  if (!session) return null;
  return (
    <>
      {/* Fora do menu, que no celular fica escondido. */}
      {createPortal(
        <>
          <Handout handout={session.handout} owner={owner} />
          <PublicReminder reminder={session.roundTracker?.lastPublicReminder} />
          {blocked && (
            <button type="button" className="btn-primary session-unblock" onClick={() => playerRef.current.unblock()}>
              🔊 Ligar o som da mesa
            </button>
          )}
        </>,
        document.body
      )}
      <label className="session-volume">
        Som da mesa neste aparelho
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={volume}
          onChange={(e) => {
            localStorage.setItem(VOLUME_KEY, e.target.value);
            setVolume(Number(e.target.value));
          }}
        />
      </label>
    </>
  );
}
