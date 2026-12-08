import {
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import { db } from "../config/firebase";

/**
 * Gravação da mesa: cada aparelho envia a própria voz em trechos curtos.
 *   sessions/{id}/recTracks/{faixa}: quem gravou e o início de cada trecho (`starts`)
 *   sessions/{id}/recChunks/{faixa}-{início}: o áudio de um trecho
 * Os trechos ficam à parte para que listar a gravação não baixe o áudio todo.
 */
const trackRef = (sessionId, trackId) => doc(db, "sessions", sessionId, "recTracks", trackId);
const chunkRef = (sessionId, trackId, at) => doc(db, "sessions", sessionId, "recChunks", `${trackId}-${at}`);
const tracksCol = (sessionId) => collection(db, "sessions", sessionId, "recTracks");
const toTracks = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data() }));

const toMs = (value) => (typeof value === "number" ? value : value?.toMillis?.());

/**
 * Abre a faixa de um aparelho.
 * Devolve também a diferença entre o relógio dele e o do servidor, para as vozes ficarem em sincronia.
 */
export async function openTrack(sessionId, { username, name }) {
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  const ref = trackRef(sessionId, id);
  const before = Date.now();
  await setDoc(ref, { username, name, active: true, starts: [], createdAt: serverTimestamp() });
  const middle = (before + Date.now()) / 2;
  const server = toMs((await getDoc(ref)).data()?.createdAt);
  return { id, clockOffset: server ? Math.round(server - middle) : 0 };
}

export async function saveChunk(sessionId, trackId, at, data) {
  await setDoc(chunkRef(sessionId, trackId, at), { data });
  // Só depois do áudio salvo, para a lista nunca apontar para um trecho que não existe.
  await updateDoc(trackRef(sessionId, trackId), { starts: arrayUnion(at) });
}

export const closeTrack = (sessionId, trackId) => updateDoc(trackRef(sessionId, trackId), { active: false });

export const subscribeTracks = (sessionId, callback) =>
  onSnapshot(tracksCol(sessionId), (snap) => callback(toTracks(snap)), (err) => console.error("subscribeTracks", err));

export async function loadChunk(sessionId, trackId, at) {
  const snap = await getDoc(chunkRef(sessionId, trackId, at));
  return snap.exists() ? snap.data().data : null;
}

export async function deleteRecording(sessionId) {
  const tracks = toTracks(await getDocs(tracksCol(sessionId)));
  for (const track of tracks) {
    const starts = track.starts || [];
    for (let i = 0; i < starts.length; i += 20) {
      await Promise.all(starts.slice(i, i + 20).map((at) => deleteDoc(chunkRef(sessionId, track.id, at))));
    }
    await deleteDoc(trackRef(sessionId, track.id));
  }
}
