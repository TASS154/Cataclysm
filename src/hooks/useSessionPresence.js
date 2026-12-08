import { useEffect } from "react";
import { PRESENCE_INTERVAL_MS, leaveSession, touchSession } from "../services/sessionService";

/**
 * Avisa que o usuário está na sessão. É isto que mantém a sessão aberta:
 * sem ninguém por SESSION_IDLE_MS, ela se encerra.
 */
export function useSessionPresence(sessionId, username, ready) {
  useEffect(() => {
    if (!sessionId || !username || !ready) return;
    let last = 0;
    const touch = () => {
      last = Date.now();
      touchSession(sessionId, username).catch((err) => console.warn("Presença não registrada:", err));
    };
    // Aba escondida no celular para o relógio; ao voltar, avisa de novo.
    const onVisible = () => {
      if (document.visibilityState === "visible" && Date.now() - last > PRESENCE_INTERVAL_MS / 2) touch();
    };
    touch();
    const timer = setInterval(touch, PRESENCE_INTERVAL_MS);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      leaveSession(sessionId, username).catch(() => {}); // a sessão pode ter acabado de ser encerrada
    };
  }, [sessionId, username, ready]);
}
