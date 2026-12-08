import {
  Bytes,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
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
  try {
    await updateDoc(trackRef(sessionId, trackId), { starts: arrayUnion(at) });
  } catch (err) {
    if ((await getDoc(trackRef(sessionId, trackId))).exists()) throw err;
    // O mestre já juntou e guardou a gravação: este trecho chegou tarde.
    await deleteDoc(chunkRef(sessionId, trackId, at));
    throw Object.assign(new Error("Gravação já encerrada"), { closed: true });
  }
}

export const closeTrack = (sessionId, trackId) => updateDoc(trackRef(sessionId, trackId), { active: false });

export const subscribeTracks = (sessionId, callback) =>
  onSnapshot(tracksCol(sessionId), (snap) => callback(toTracks(snap)), (err) => console.error("subscribeTracks", err));

export async function loadChunk(sessionId, trackId, at) {
  const snap = await getDoc(chunkRef(sessionId, trackId, at));
  return snap.exists() ? snap.data().data : null;
}

export const listTracks = async (sessionId) => toTracks(await getDocs(tracksCol(sessionId)));

/** Apaga as vozes separadas. Sem `tracks`, as da sessão inteira. */
export async function deleteRecording(sessionId, tracks) {
  tracks ??= await listTracks(sessionId);
  for (const track of tracks) {
    const starts = track.starts || [];
    for (let i = 0; i < starts.length; i += 20) {
      await Promise.all(starts.slice(i, i + 20).map((at) => deleteDoc(chunkRef(sessionId, track.id, at))));
    }
    await deleteDoc(trackRef(sessionId, track.id));
  }
}

/** Sessões do mestre com vozes ainda não juntadas e guardadas. */
export const subscribePendingSessions = (gmUsername, callback) =>
  onSnapshot(
    query(collection(db, "sessions"), where("gmUsername", "==", gmUsername), where("recordingPending", "==", true)),
    (snap) => callback(snap.docs.map((d) => ({ ...d.data(), id: d.id }))),
    (err) => console.error("subscribePendingSessions", err)
  );

/**
 * Gravações prontas, na conta do mestre:
 *   users/{nome}/recordings/{id}: nome, data, duração e quem falou
 *   users/{nome}/recordingParts/{id}-{n}: o MP3 em partes, pelo limite de 1 MB por documento
 */
const PART_BYTES = 900000;
const savedRef = (username, id) => doc(db, "users", username, "recordings", id);
const partRef = (username, id, n) => doc(db, "users", username, "recordingParts", `${id}-${n}`);

export async function saveRecording(username, id, info, blob, onProgress) {
  const parts = Math.ceil(blob.size / PART_BYTES);
  for (let n = 0; n < parts; n++) {
    onProgress?.(n / parts);
    const bytes = new Uint8Array(await blob.slice(n * PART_BYTES, (n + 1) * PART_BYTES).arrayBuffer());
    await setDoc(partRef(username, id, n), { data: Bytes.fromUint8Array(bytes) });
  }
  // Por último: uma gravação na lista está sempre completa.
  await setDoc(savedRef(username, id), { ...info, parts, size: blob.size });
}

export async function loadRecording(username, recording, onProgress) {
  const parts = [];
  for (let n = 0; n < recording.parts; n++) {
    onProgress?.(n / recording.parts);
    const snap = await getDoc(partRef(username, recording.id, n));
    if (!snap.exists()) throw new Error("falta uma parte do arquivo");
    parts.push(snap.data().data.toUint8Array());
  }
  return new Blob(parts, { type: "audio/mpeg" });
}

export const subscribeRecordings = (username, callback, onError) =>
  onSnapshot(
    collection(db, "users", username, "recordings"),
    (snap) => callback(snap.docs.map((d) => ({ ...d.data(), id: d.id })).sort((a, b) => b.at - a.at)),
    onError
  );

export const renameRecording = (username, id, name) => updateDoc(savedRef(username, id), { name });

export async function deleteSavedRecording(username, recording) {
  // As partes primeiro: se falhar no meio, ela continua na lista e dá para tentar de novo.
  for (let n = 0; n < recording.parts; n++) await deleteDoc(partRef(username, recording.id, n));
  await deleteDoc(savedRef(username, recording.id));
}
