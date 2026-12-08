import React, { useEffect, useRef, useState } from "react";
import { LibraryImage } from "./LibraryImage";
import { updateSession } from "../services/sessionService";
import { switchSystem } from "../services/systemService";
import { system } from "../systems";
import { getCurrentParticipant, normalizeRoundTracker } from "../utils/roundTracker";
import { STAT_LABELS, TEST } from "../utils/rampageRules";
import { notifyError } from "../ui/feedback";
import { chime } from "../ui/chime";
import "./SessionAlerts.css";

const TURN_MS = 6000;
const REQUEST_MAX_AGE = 2 * 60 * 60 * 1000;
const WHISPER_MAX_AGE = 6 * 60 * 60 * 1000;
/** Sussurros e baús já vistos neste aparelho: recarregar a página não os mostra de novo nem perde os novos. */
const READ_KEY = "whispersRead";

function loadRead() {
  try {
    return JSON.parse(localStorage.getItem(READ_KEY)) || [];
  } catch {
    return [];
  }
}

/** Com a aba escondida, o aviso também aparece no título dela. */
function flagTitle(text) {
  if (document.visibilityState === "visible") return;
  const before = document.title;
  document.title = text;
  const restore = () => {
    if (document.visibilityState !== "visible") return;
    if (document.title === text) document.title = before;
    document.removeEventListener("visibilitychange", restore);
  };
  document.addEventListener("visibilitychange", restore);
}

/** Avisos da mesa que valem em qualquer tela da sessão: vez, testes pedidos, sussurros, baús e pausa. */
export default function SessionAlerts({ sessionId, session, isGM, username, feed, feedVisible, chest, onOpenChest, onReply, onRollRequest }) {
  const [turnShown, setTurnShown] = useState(false);
  const [skipped, setSkipped] = useState([]);
  const [rolling, setRolling] = useState(false);
  const lastTurn = useRef(null);
  const lastPause = useRef(null);
  const lastRequest = useRef(null);
  const [read, setRead] = useState(loadRead);

  const tracker = normalizeRoundTracker(session?.roundTracker);
  const current = getCurrentParticipant(tracker);
  const myTurn = !isGM && !!current?.ownerUsername && current.ownerUsername === username;
  const turnKey = session ? `${tracker.initiativeAt || 0}:${tracker.currentRound}:${tracker.currentTurnIndex}:${current?.id || ""}` : null;

  useEffect(() => {
    if (!turnKey) return;
    const first = lastTurn.current === null;
    const changed = lastTurn.current !== turnKey;
    lastTurn.current = turnKey;
    if (!changed) return;
    setTurnShown(myTurn);
    if (!myTurn || first) return;
    chime("turn");
    navigator.vibrate?.([120, 60, 120]);
    flagTitle("🔔 Sua vez!");
  }, [turnKey, myTurn]);

  useEffect(() => {
    if (!turnShown) return;
    const timer = setTimeout(() => setTurnShown(false), TURN_MS);
    return () => clearTimeout(timer);
  }, [turnShown, turnKey]);

  const request = isGM
    ? null
    : feed.find(
        (e) =>
          e.kind === "request" &&
          e.targets?.includes(username) &&
          Date.now() - e.timestamp < REQUEST_MAX_AGE &&
          !skipped.includes(e.id) &&
          !feed.some((r) => r.requestId === e.id && r.roller === username)
      );
  const requestId = request?.id;
  useEffect(() => {
    if (!requestId || lastRequest.current === requestId) return;
    lastRequest.current = requestId;
    chime("request");
    flagTitle("🎲 O mestre pediu um teste");
  }, [requestId]);

  const whisper = feed.find(
    (e) =>
      e.kind === "chat" &&
      e.visibility === "targets" &&
      e.roller !== username &&
      e.targets?.includes(username) &&
      Date.now() - e.timestamp < WHISPER_MAX_AGE &&
      !read.includes(e.id)
  );
  const whisperId = whisper?.id;
  const markRead = (id) =>
    setRead((list) => {
      const next = [...list, id].slice(-200);
      localStorage.setItem(READ_KEY, JSON.stringify(next));
      return next;
    });
  useEffect(() => {
    if (!whisperId) return;
    if (feedVisible) {
      markRead(whisperId);
      return;
    }
    chime("request");
    flagTitle("🤫 Sussurro para você");
  }, [whisperId, feedVisible]);

  // Cada abertura do baú avisa uma vez.
  const chestKey = chest ? `${chest.id}:${chest.openedAt}` : "";
  const seeChest = () => markRead(chestKey);

  const pauseAt = isGM ? session?.pauseRequest?.at || 0 : 0;
  useEffect(() => {
    if (!pauseAt || lastPause.current === pauseAt) return;
    lastPause.current = pauseAt;
    chime("pause");
    flagTitle("✋ Pediram uma pausa");
  }, [pauseAt]);

  const patch = (data) => updateSession(sessionId, data).catch((err) => notifyError(err.message));

  const roll = async () => {
    setRolling(true);
    try {
      await onRollRequest(request);
    } finally {
      setRolling(false);
    }
  };

  if (!session) return null;
  return (
    <div className="session-alerts" aria-live="assertive">
      {pauseAt > 0 && (
        <div className="session-alert session-alert--pause">
          <span>
            <strong>Alguém pediu uma pausa na cena.</strong>
            <small>O pedido é anônimo. Só você está vendo.</small>
          </span>
          <button type="button" className="btn-primary" onClick={() => patch({ paused: true, pauseRequest: null })}>
            Pausar para todos
          </button>
          <button type="button" className="btn-outline" onClick={() => patch({ pauseRequest: null })}>
            Já vi
          </button>
        </div>
      )}
      {session.systemId && session.systemId !== system.id && (
        <div className="session-alert">
          <span>
            <strong>Esta mesa usa {session.systemName || "outro sistema"}</strong>
            <small>Você está com {system.name}. A página recarrega ao trocar.</small>
          </span>
          <button type="button" className="btn-primary" onClick={() => switchSystem(session.systemId).catch((err) => notifyError(err.message))}>
            Trocar
          </button>
        </div>
      )}
      {session.paused && (
        <div className="session-alert">
          <span>
            <strong>Cena em pausa</strong>
            <small>{isGM ? "Todos veem este aviso." : "O mestre retoma quando a mesa estiver pronta."}</small>
          </span>
          {isGM && (
            <button type="button" className="btn-primary" onClick={() => patch({ paused: false })}>
              Retomar
            </button>
          )}
        </div>
      )}
      {request && (
        <div className="session-alert">
          <span>
            <strong>{request.title}</strong>
            <small>
              O mestre pediu {TEST.dice}
              {[request.attribute !== "puro" && (STAT_LABELS[request.attribute] || request.attribute), request.skillLabel]
                .filter(Boolean)
                .map((name, i) => `${i || !TEST.under ? " + " : " ≤ "}${name}`)}
              {request.mode === "advantage" ? " com vantagem" : request.mode === "disadvantage" ? " com desvantagem" : ""}
            </small>
          </span>
          <button type="button" className="btn-primary" disabled={rolling} onClick={roll}>
            Rolar
          </button>
          <button type="button" className="icon-btn" aria-label="Dispensar pedido" onClick={() => setSkipped((s) => [...s, request.id])}>
            ×
          </button>
        </div>
      )}
      {whisper && !feedVisible && (
        <div className="session-alert session-alert--whisper" key={whisper.id}>
          <span>
            <small>{whisper.characterName || whisper.roller} sussurra para você</small>
            {whisper.text && <strong>{whisper.text}</strong>}
            {whisper.imageId && <LibraryImage owner={whisper.roller} id={whisper.imageId} alt="Imagem do sussurro" />}
          </span>
          <button
            type="button"
            className="btn-outline"
            onClick={() => {
              markRead(whisper.id);
              onReply(whisper.roller);
            }}
          >
            Responder
          </button>
          <button type="button" className="btn-primary" onClick={() => markRead(whisper.id)}>
            Li
          </button>
        </div>
      )}
      {chest && !read.includes(chestKey) && (
        <div className="session-alert">
          <span>
            <strong>
              {chest.icon} {chest.name}
            </strong>
            <small>Está aberto. Pegue o que quiser.</small>
          </span>
          <button
            type="button"
            className="btn-primary"
            onClick={() => {
              seeChest();
              onOpenChest(chest.id);
            }}
          >
            Ver
          </button>
          <button type="button" className="icon-btn" aria-label="Dispensar aviso" onClick={seeChest}>
            ×
          </button>
        </div>
      )}
      {turnShown && (
        <button type="button" className="session-alert session-alert--turn" onClick={() => setTurnShown(false)}>
          <strong>Sua vez!</strong>
        </button>
      )}
    </div>
  );
}
