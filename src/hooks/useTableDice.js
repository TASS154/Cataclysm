import { useEffect, useRef, useState } from "react";
import { setActiveDiceSet, showThrow } from "../dice/rollDice";
import { subscribeActiveSet } from "../services/diceSetService";

/** Conjunto de dados em uso pela conta, já valendo para as próximas rolagens. */
export function useActiveDiceSet(username) {
  const [set, setSet] = useState(null);
  useEffect(() => {
    const apply = (next) => {
      setActiveDiceSet(next);
      setSet(next);
    };
    const stop = subscribeActiveSet(username, apply);
    return () => {
      stop();
      apply(null);
    };
  }, [username]);
  return set;
}

/** Mostra na tela os dados que as outras pessoas rolam. Os de antes de entrar não contam. */
export function useTableDice(feed, loaded, username) {
  const seen = useRef(null);
  useEffect(() => {
    if (!loaded) {
      seen.current = null;
      return;
    }
    const before = seen.current;
    seen.current = new Set(feed.map((e) => e.id));
    if (!before) return;
    const fresh = feed.filter((e) => !before.has(e.id) && e.roller !== username && (e.kind === "roll" || e.kind === "initiative"));
    // Várias de uma vez: só a última cabe na tela.
    if (fresh.length) showThrow(fresh.at(-1)).catch((err) => console.warn("Dados da mesa não mostrados:", err));
  }, [feed, loaded, username]);
}
