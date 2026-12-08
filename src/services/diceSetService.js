import { addDoc, collection, deleteDoc, doc, getDoc, onSnapshot, setDoc } from "firebase/firestore";
import { db } from "../config/firebase";
import { normalizeSet } from "../dice/diceSets";

/**
 * users/{nome}/diceSets/{id}: conjuntos da pessoa (ver dice/diceSets.js), com `updatedAt`
 * users/{nome}/preferences/dice: { setId } do conjunto em uso; "" usa as cores do sistema
 */
const setsCol = (username) => collection(db, "users", username, "diceSets");
const setRef = (username, id) => doc(db, "users", username, "diceSets", id);
const prefRef = (username) => doc(db, "users", username, "preferences", "dice");
const toSet = (snap) => ({ ...snap.data(), id: snap.id });

export const subscribeDiceSets = (username, callback, onError) =>
  onSnapshot(setsCol(username), (snap) => callback(snap.docs.map(toSet).sort((a, b) => a.name.localeCompare(b.name))), onError);

export const subscribeActiveSetId = (username, callback) =>
  onSnapshot(prefRef(username), (snap) => callback((snap.exists() && snap.data().setId) || ""), (err) => console.warn("Dados em uso:", err));

/** O conjunto em uso, ou null. */
export function subscribeActiveSet(username, callback) {
  let stopSet = () => {};
  const stopPref = subscribeActiveSetId(username, (id) => {
    stopSet();
    stopSet = id
      ? onSnapshot(setRef(username, id), (snap) => callback(snap.exists() ? toSet(snap) : null), (err) => console.warn("Conjunto de dados:", err))
      : () => {};
    if (!id) callback(null);
  });
  return () => {
    stopPref();
    stopSet();
  };
}

export const chooseDiceSet = (username, setId) => setDoc(prefRef(username), { setId });

/** Grava e devolve o id. */
export async function saveDiceSet(username, { id, ...data }) {
  const set = { ...normalizeSet(data), updatedAt: Date.now() };
  if (!id) return (await addDoc(setsCol(username), set)).id;
  await setDoc(setRef(username, id), set);
  return id;
}

export const deleteDiceSet = (username, id) => deleteDoc(setRef(username, id));

const cache = new Map();

/** Conjunto de outra pessoa. `at` é a versão: se ela mudar os dados, são baixados de novo. */
export function fetchDiceSet(owner, { id, at }) {
  const key = `${owner}/${id}/${at}`;
  if (!cache.has(key)) {
    const request = getDoc(setRef(owner, id)).then((snap) => (snap.exists() ? toSet(snap) : null));
    request.catch(() => cache.delete(key));
    cache.set(key, request);
  }
  return cache.get(key);
}
