import { addDoc, arrayUnion, collection, deleteDoc, doc, onSnapshot, runTransaction, updateDoc } from "firebase/firestore";
import { db } from "../config/firebase";
import { givePatch, receivePatch, takeEntry } from "../utils/loot";

/**
 * sessions/{id}/objects/{id}: coisas no mapa que podem ser pegas.
 *   kind: "item" (some do mapa ao ser pego) | "chest" (baú: o mestre abre e cada um pega o que quer)
 *   items: ver utils/loot.js; fixed: só dá para examinar
 *   hidden: só o mestre e quem está em visibleTo veem
 */
const objectRef = (sessionId, id) => doc(db, "sessions", sessionId, "objects", id);
const sheetRef = (owner, id) => doc(db, "users", owner, "characters", id);

const EMPTY = {
  kind: "item",
  name: "Objeto",
  icon: "📦",
  imageId: "",
  description: "",
  items: [],
  fixed: false,
  hidden: false,
  visibleTo: [],
  opened: false,
  openedAt: 0,
  x: 0,
  y: 0,
  mapIndex: 0,
};

export const subscribeObjects = (sessionId, callback) =>
  onSnapshot(
    collection(db, "sessions", sessionId, "objects"),
    (snap) => callback(snap.docs.map((d) => ({ ...d.data(), id: d.id }))),
    (err) => console.error("subscribeObjects", err)
  );

export const addObject = (sessionId, data) =>
  addDoc(collection(db, "sessions", sessionId, "objects"), { ...EMPTY, ...data });

export const updateObject = (sessionId, id, patch) => updateDoc(objectRef(sessionId, id), patch);
export const deleteObject = (sessionId, id) => deleteDoc(objectRef(sessionId, id));
export const revealObject = (sessionId, id, username) => updateObject(sessionId, id, { visibleTo: arrayUnion(username) });

/**
 * Passa um item do objeto para uma ficha. A transação garante que duas pessoas
 * não fiquem com a mesma coisa. Devolve o que foi pego.
 */
export function takeFromObject(sessionId, objectId, itemId, quantity, owner, characterId) {
  return runTransaction(db, async (tx) => {
    const from = await tx.get(objectRef(sessionId, objectId));
    const to = await tx.get(sheetRef(owner, characterId));
    if (!to.exists()) throw new Error("sua ficha não foi encontrada.");
    const object = from.exists() ? from.data() : { items: [] };
    const { items, taken } = takeEntry(object.items, itemId, quantity);
    if (!taken) throw new Error("outra pessoa pegou primeiro.");
    tx.update(sheetRef(owner, characterId), receivePatch(to.data(), taken));
    if (!items.length && object.kind !== "chest") tx.delete(objectRef(sessionId, objectId));
    else tx.update(objectRef(sessionId, objectId), { items });
    return taken;
  });
}

/** Tira da ficha de quem dá e entrega no mesmo passo: o item não some nem fica com os dois. */
async function readGiver(tx, from, item, entry) {
  const ref = sheetRef(from.username, from.characterId);
  const snap = await tx.get(ref);
  const patch = snap.exists() && givePatch(snap.data(), item, entry.quantity);
  if (!patch) throw new Error("esse item mudou. Tente de novo.");
  return { ref, patch };
}

/** `from` e `to`: { username, characterId }. `item` é como está na ficha; `entry` é o que vai embora. */
export const passToSheet = (from, item, entry, to) =>
  runTransaction(db, async (tx) => {
    const giver = await readGiver(tx, from, item, entry);
    const ref = sheetRef(to.username, to.characterId);
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error("a ficha dessa pessoa não foi encontrada.");
    tx.update(giver.ref, giver.patch);
    tx.update(ref, receivePatch(snap.data(), entry));
  });

export const dropOnMap = (from, item, entry, sessionId, place) =>
  runTransaction(db, async (tx) => {
    const giver = await readGiver(tx, from, item, entry);
    tx.update(giver.ref, giver.patch);
    tx.set(objectRef(sessionId, entry.id), {
      ...EMPTY,
      name: entry.name,
      icon: entry.coin ? "💰" : "📦",
      description: entry.description,
      items: [entry],
      ...place,
    });
  });
