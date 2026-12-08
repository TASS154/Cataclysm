import { useCallback, useEffect, useMemo, useState } from "react";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { db } from "../config/firebase";
import { TOUR_VERSION, tourSteps } from "../data/tourSteps";
import { isMestreAccount } from "../utils/mestreAccount";

const SAVE_TIMEOUT = 12000;
const tourRef = (username) => doc(db, "users", username, "preferences", "tour");

/**
 * Tour de novidades da conta, em users/{username}/preferences/tour: { version, step, done }.
 * `done` só é gravado pelo botão Concluir, no último passo. Quem sai antes recebe o convite
 * de novo na próxima vez que entrar, e continua de onde parou.
 */
export function useTour(username) {
  const steps = useMemo(() => tourSteps(isMestreAccount(username)), [username]);
  const [phase, setPhase] = useState("closed"); // "closed" | "invite" | "running"
  const [index, setIndex] = useState(0);
  const [done, setDone] = useState(false);

  useEffect(() => {
    setPhase("closed");
    setIndex(0);
    setDone(false);
    if (!username) return;
    let active = true;
    getDoc(tourRef(username))
      .then((snap) => {
        if (!active) return;
        const saved = snap.exists() && snap.data().version === TOUR_VERSION ? snap.data() : {};
        if (saved.done) {
          setDone(true);
          return;
        }
        setIndex(Math.max(0, steps.findIndex((s) => s.id === saved.step)));
        setPhase((p) => (p === "closed" ? "invite" : p));
      })
      .catch((err) => console.warn("Não foi possível conferir o tour:", err));
    return () => {
      active = false;
    };
  }, [username, steps]);

  const go = useCallback(
    (next) => {
      setIndex(next);
      // Rever um tour já concluído não mexe no que está salvo.
      if (done) return;
      setDoc(tourRef(username), { version: TOUR_VERSION, step: steps[next].id, done: false }).catch((err) =>
        console.warn("Progresso do tour não salvo:", err)
      );
    },
    [done, steps, username]
  );

  const finish = useCallback(async () => {
    if (!done) {
      let timer;
      // Sem internet, o Firestore não responde nem dá erro.
      const timeout = new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("sem resposta do servidor")), SAVE_TIMEOUT);
      });
      const save = setDoc(tourRef(username), { version: TOUR_VERSION, step: steps.at(-1).id, done: true, doneAt: Date.now() });
      await Promise.race([save, timeout]).finally(() => clearTimeout(timer));
      setDone(true);
    }
    setPhase("closed");
    setIndex(0);
  }, [done, steps, username]);

  return {
    steps,
    phase,
    index,
    go,
    finish,
    start: () => setPhase("running"),
    /** Pelo menu: quem já concluiu vê do começo; quem não, continua de onde parou. */
    open: () => {
      if (done) setIndex(0);
      setPhase("running");
    },
    close: () => setPhase("closed"),
  };
}
