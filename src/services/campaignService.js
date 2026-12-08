import {
  addDoc,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { db } from "../config/firebase";

/**
 * campaigns/{id}: { name, description, gmUsername, members: [usuários], createdAt }
 * campaigns/{id}/entries/{id}: { type, at, title, text, ... }
 *   journal: diário de uma sessão; `auto` é o resumo automático e `text` são as notas do mestre
 *   plot: trama, só do mestre; `done` marca as resolvidas
 *   handout: imagem já mostrada (`imageId` na biblioteca do mestre)
 */
const campaignRef = (id) => doc(db, "campaigns", id);
const entriesCol = (id) => collection(db, "campaigns", id, "entries");
const rows = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data() }));

export async function listCampaigns(username) {
  const col = collection(db, "campaigns");
  const [mine, playing] = await Promise.all([
    getDocs(query(col, where("gmUsername", "==", username))),
    getDocs(query(col, where("members", "array-contains", username))),
  ]);
  const all = new Map([...rows(mine), ...rows(playing)].map((c) => [c.id, c]));
  return [...all.values()].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

export async function createCampaign(username, name) {
  const ref = await addDoc(collection(db, "campaigns"), {
    name: String(name).trim() || "Campanha",
    description: "",
    gmUsername: username,
    members: [],
    createdAt: Date.now(),
  });
  return ref.id;
}

export const updateCampaign = (id, patch) => updateDoc(campaignRef(id), patch);

/** Quem joga numa sessão da campanha passa a ver o mural e o diário compartilhado. */
export const joinCampaign = (id, username) => updateDoc(campaignRef(id), { members: arrayUnion(username) });

export async function deleteCampaign(id) {
  const snap = await getDocs(entriesCol(id));
  await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
  await deleteDoc(campaignRef(id));
}

export const subscribeCampaign = (id, callback, onError) =>
  onSnapshot(campaignRef(id), (snap) => callback(snap.exists() ? { id: snap.id, ...snap.data() } : null), onError);

export const subscribeEntries = (id, callback, onError) =>
  onSnapshot(entriesCol(id), (snap) => callback(rows(snap).sort((a, b) => (b.at || 0) - (a.at || 0))), onError);

export const addEntry = (id, entry) => addDoc(entriesCol(id), { at: Date.now(), title: "", text: "", ...entry });

/** Cria ou completa uma entrada com id próprio, sem apagar o que o mestre escreveu nela. */
export const mergeEntry = (id, entryId, patch) => setDoc(doc(db, "campaigns", id, "entries", entryId), patch, { merge: true });

export const updateEntry = (id, entryId, patch) => updateDoc(doc(db, "campaigns", id, "entries", entryId), patch);
export const deleteEntry = (id, entryId) => deleteDoc(doc(db, "campaigns", id, "entries", entryId));
