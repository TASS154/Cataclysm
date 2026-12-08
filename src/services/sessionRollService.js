import {
  collection,
  addDoc,
  deleteDoc,
  doc,
  query,
  orderBy,
  limit,
  onSnapshot,
} from "firebase/firestore";
import { db } from "../config/firebase";

/** Devolve o id da entrada, ou undefined se não foi salva. */
export async function saveSessionRoll(sessionId, rollData) {
  if (!sessionId) return;
  try {
    const ref = await addDoc(collection(db, "sessions", sessionId, "rolls"), {
      ...rollData,
      timestamp: Date.now(),
    });
    return ref.id;
  } catch (error) {
    console.error("Error saving session roll:", error);
  }
}

/** Acontecimento da sessão (queda, troca de cena…): aparece na mesa e alimenta o diário. */
export const logSessionEvent = (sessionId, type, text, { visibility = "all", roller = "", targets } = {}) =>
  saveSessionRoll(sessionId, { kind: "event", type, text, visibility, roller, ...(targets ? { targets } : {}) });

export const deleteSessionRoll = (sessionId, id) => deleteDoc(doc(db, "sessions", sessionId, "rolls", id));

export function subscribeSessionRolls(sessionId, callback, limitCount = 40) {
  if (!sessionId) return () => {};
  const q = query(
    collection(db, "sessions", sessionId, "rolls"),
    orderBy("timestamp", "desc"),
    limit(limitCount)
  );
  return onSnapshot(
    q,
    (snap) => {
      callback(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    },
    (err) => console.error("subscribeSessionRolls", err)
  );
}
