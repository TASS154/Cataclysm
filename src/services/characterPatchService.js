import { doc, getDoc, setDoc, updateDoc, onSnapshot } from "firebase/firestore";
import { db } from "../config/firebase";
import { diffSheet } from "../utils/sheetSync";

const characterRef = (owner, id) => doc(db, "users", owner, "characters", id);

/** Última versão lida de cada ficha: ao gravar, só o que mudou em relação a ela é enviado. */
const lastFetched = new Map();

/** Lê ficha de outro usuário (necessário para painel GM / ticks). */
export async function fetchCharacterSheet(ownerUsername, characterId) {
  if (!ownerUsername || !characterId) return null;
  const ref = characterRef(ownerUsername, characterId);
  const snap = await getDoc(ref);
  if (!snap.exists()) return null;
  lastFetched.set(ref.path, snap.data());
  return { id: snap.id, ...snap.data() };
}

/** Acompanha uma ficha em tempo real. */
export function subscribeCharacterSheet(ownerUsername, characterId, callback) {
  if (!ownerUsername || !characterId) return () => {};
  return onSnapshot(
    characterRef(ownerUsername, characterId),
    (snap) => callback(snap.exists() ? { id: snap.id, ...snap.data() } : null),
    (err) => console.error("subscribeCharacterSheet", err)
  );
}

/** Grava só as diferenças, para não desfazer o que o jogador salvou nesse meio-tempo. */
export async function writeCharacterSheet(ownerUsername, characterId, sheet) {
  if (!ownerUsername || !characterId || !sheet) return;
  const ref = characterRef(ownerUsername, characterId);
  const base = lastFetched.get(ref.path);
  const data = { ...sheet, owner: ownerUsername };
  delete data.id;
  if (!base) {
    await setDoc(ref, JSON.parse(JSON.stringify(data)), { merge: true });
    return;
  }
  const patch = diffSheet(base, data);
  if (Object.keys(patch).length) await updateDoc(ref, patch);
  lastFetched.set(ref.path, JSON.parse(JSON.stringify(data)));
}
