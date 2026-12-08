import { useEffect, useMemo, useState } from "react";
import { subscribeSession } from "../services/sessionService";
import { subscribeSessionRolls } from "../services/sessionRollService";

/** Sessão e mensagens/rolagens da mesa, sem as rolagens secretas que este usuário não deve ver. */
export function useSessionFeed(sessionId, username) {
  const [session, setSession] = useState(null);
  const [entries, setEntries] = useState(null); // null até a primeira leitura

  useEffect(() => {
    setSession(null);
    setEntries(null);
    if (!sessionId) return;
    const stopSession = subscribeSession(sessionId, setSession);
    const stopRolls = subscribeSessionRolls(sessionId, setEntries, 60);
    return () => {
      stopSession();
      stopRolls();
    };
  }, [sessionId]);

  const isGM = !!session && session.gmUsername === username;
  const feed = useMemo(
    () =>
      (entries || [])
        .filter((e) => {
          if (isGM || e.roller === username) return true;
          return e.visibility === "targets" ? e.targets?.includes(username) : e.visibility !== "gm";
        })
        .reverse(),
    [entries, isGM, username]
  );
  return { session, isGM, feed, loaded: entries !== null && !!session };
}
