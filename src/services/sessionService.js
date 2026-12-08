import {
  collection,
  orderBy,
  query,
  where,
  addDoc,
  setDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  updateDoc,
  deleteDoc,
  serverTimestamp,
  writeBatch,
} from "firebase/firestore";
import { db } from "../config/firebase";
import { mergeEntry } from "./campaignService";
import { deleteRecording } from "./recordingService";
import { logSessionEvent } from "./sessionRollService";
import { buildAwards } from "../utils/awards";
import { buildDiary } from "../utils/diary";
import { system } from "../systems";
import { normalizeScene, sceneSwitchPatch } from "../utils/scenes";

const SESSIONS_COLLECTION = "sessions";
const TOKENS_SUBCOLLECTION = "tokens";
const AREAS_SUBCOLLECTION = "areas";
const ROLLS_SUBCOLLECTION = "rolls";
const OBJECTS_SUBCOLLECTION = "objects";

/** Uma sessão se encerra depois deste tempo sem ninguém dentro. */
export const SESSION_IDLE_MS = 6 * 60 * 60 * 1000;
/** De quanto em quanto tempo quem está na sessão avisa que continua lá. */
export const PRESENCE_INTERVAL_MS = 20 * 60 * 1000;

export function sanitizeSessionId(raw) {
  return String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9_-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^[-_]+|[-_]+$/g, "")
    .slice(0, 64);
}

function createdAtToMs(createdAt) {
  if (!createdAt) return null;
  if (typeof createdAt.toMillis === "function") return createdAt.toMillis();
  if (typeof createdAt.seconds === "number") return createdAt.seconds * 1000;
  if (typeof createdAt === "number") return createdAt;
  const parsed = Date.parse(createdAt);
  return Number.isFinite(parsed) ? parsed : null;
}

/** Última vez que havia alguém na sessão (ou a criação, se ninguém entrou). */
export function sessionLastActive(session) {
  const times = [session.createdAt, session.lastActiveAt].map(createdAtToMs).filter((t) => t != null);
  return times.length ? Math.max(...times) : null;
}

export function isSessionExpired(session, now = Date.now()) {
  if (!session) return true;
  if (session.shelved) return false; // guardada pelo mestre: não tem prazo
  const last = sessionLastActive(session);
  return last != null && now - last >= SESSION_IDLE_MS;
}

/** Nomes de quem deu sinal há pouco. */
export function onlineNames(session, now = Date.now()) {
  return Object.values(session?.presence || {})
    .filter((p) => p?.at && now - p.at < PRESENCE_INTERVAL_MS * 1.5)
    .map((p) => p.name);
}

// Ponto, til e asterisco têm significado próprio nos caminhos de campo do Firestore.
const presenceKey = (username) =>
  encodeURIComponent(username).replace(/[.~*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

export function touchSession(sessionId, username) {
  return updateDoc(doc(db, SESSIONS_COLLECTION, sessionId), {
    lastActiveAt: serverTimestamp(),
    [`presence.${presenceKey(username)}`]: { name: username, at: Date.now() },
  });
}

export function leaveSession(sessionId, username) {
  return updateDoc(doc(db, SESSIONS_COLLECTION, sessionId), {
    lastActiveAt: serverTimestamp(),
    [`presence.${presenceKey(username)}`]: { name: username, at: 0 },
  });
}

/** Reação de quem está na mesa. Só a última de cada pessoa fica guardada. */
export const sendReaction = (sessionId, username, reaction) =>
  updateDoc(doc(db, SESSIONS_COLLECTION, sessionId), {
    [`reactions.${presenceKey(username)}`]: { ...reaction, by: username, at: Date.now() },
  });

const openSessionsQuery = () => query(collection(db, SESSIONS_COLLECTION), where("shelved", "==", false));
const withId = (d) => ({ id: d.id, ...d.data() });

/** Sessões em andamento, das usadas há menos tempo para as mais antigas. Encerra as vazias no caminho. */
export async function listOpenSessions() {
  const all = (await getDocs(openSessionsQuery())).docs.map(withId);
  all.filter((s) => isSessionExpired(s)).forEach((s) => closeSession(s).catch(console.error));
  return all
    .filter((s) => !isSessionExpired(s))
    .sort((a, b) => (sessionLastActive(b) || 0) - (sessionLastActive(a) || 0));
}

/** Sessões de um mestre, abertas e guardadas. */
export async function listGmSessions(gmUsername) {
  const snap = await getDocs(query(collection(db, SESSIONS_COLLECTION), where("gmUsername", "==", gmUsername)));
  const all = snap.docs.map(withId);
  await Promise.all(
    all.filter((s) => isSessionExpired(s)).map(async (s) => {
      const kept = await closeSession(s);
      if (kept) s.shelved = true;
      else s.gone = true;
    })
  );
  return all
    .filter((s) => !s.gone)
    .sort((a, b) => (sessionLastActive(b) || 0) - (sessionLastActive(a) || 0));
}

async function deleteSubcollection(sessionId, subName) {
  const col = collection(db, SESSIONS_COLLECTION, sessionId, subName);
  const snap = await getDocs(col);
  if (snap.empty) return;
  const docs = snap.docs;
  for (let i = 0; i < docs.length; i += 400) {
    const chunk = docs.slice(i, i + 400);
    const batch = writeBatch(db);
    chunk.forEach((d) => batch.delete(d.ref));
    await batch.commit();
  }
}

/**
 * Remove sessão e subcoleções (tokens, áreas, rolagens e objetos).
 */
export async function deleteSessionFully(sessionId) {
  if (!sessionId) return;
  await Promise.all([
    deleteSubcollection(sessionId, TOKENS_SUBCOLLECTION),
    deleteSubcollection(sessionId, AREAS_SUBCOLLECTION),
    deleteSubcollection(sessionId, ROLLS_SUBCOLLECTION),
    deleteSubcollection(sessionId, OBJECTS_SUBCOLLECTION),
    deleteRecording(sessionId),
  ]);
  await deleteDoc(doc(db, SESSIONS_COLLECTION, sessionId));
}

/** Uma sessão de campanha, ou com gravação ainda não guardada, é guardada em vez de apagada. */
const keepsAfterClosing = (session) => !!(session.campaignId || session.recordingPending);

/** Tudo o que a mesa registrou desde que a sessão foi aberta pela última vez. */
async function listPlayed(session) {
  const snap = await getDocs(query(collection(db, SESSIONS_COLLECTION, session.id, ROLLS_SUBCOLLECTION), orderBy("timestamp")));
  return snap.docs.map((d) => d.data()).filter((e) => e.timestamp >= (session.openedAt || 0));
}

const awardOptions = (session) => ({ gmUsername: session.gmUsername, under: !!system.dice.rollUnder });

/** Calcula os prêmios e mostra para a mesa. Devolve false se não houve o que premiar. */
export async function showAwards(session) {
  const list = buildAwards(await listPlayed(session), awardOptions(session));
  if (!list.length) return false;
  await updateSession(session.id, { awards: { list, at: Date.now() } });
  return true;
}

async function saveDiary(session) {
  if (!session.campaignId) return;
  const openedAt = session.openedAt || 0;
  const auto = buildDiary(await listPlayed(session), awardOptions(session));
  if (!auto) return;
  // O id fixo impede diário repetido quando dois aparelhos encerram ao mesmo tempo.
  await mergeEntry(session.campaignId, `${session.id}-${openedAt}`, {
    type: "journal",
    title: session.name || "Sessão",
    sessionId: session.id,
    at: openedAt || Date.now(),
    auto,
  });
}

/** Guarda a sessão na gaveta: some da lista e só o mestre entra. */
export function shelveSession(session) {
  return updateDoc(doc(db, SESSIONS_COLLECTION, session.id), {
    shelved: true,
    shelvedAt: Date.now(),
    used: !!(session.used || session.openedAt),
    music: null,
    awards: null,
    presentation: null,
    paused: false,
    pauseRequest: null,
    "recording.active": false,
  });
}

/** Abre uma sessão guardada para os jogadores. */
export function openShelvedSession(sessionId) {
  return updateDoc(doc(db, SESSIONS_COLLECTION, sessionId), {
    shelved: false,
    used: true,
    openedAt: Date.now(),
    lastActiveAt: serverTimestamp(),
  });
}

/** Encerra: guarda com o diário na campanha ou apaga tudo. Devolve true se foi guardada. */
export async function closeSession(session) {
  if (!keepsAfterClosing(session)) {
    await deleteSessionFully(session.id);
    return false;
  }
  // O diário é um extra: falhar nele não pode impedir a sessão de ser guardada.
  await saveDiary(session).catch((err) => console.error("Diário não gerado:", err));
  await shelveSession(session);
  return true;
}

export async function purgeExpiredSessions() {
  const expired = (await getDocs(openSessionsQuery())).docs.map(withId).filter((s) => isSessionExpired(s));
  for (const session of expired) await closeSession(session);
}

/** Copia tokens, áreas e objetos de outra sessão, com as mesmas cenas. Os baús voltam fechados. */
export async function copySessionContents(fromId, toId, { tokens = true, areas = true } = {}) {
  const parts = [tokens && TOKENS_SUBCOLLECTION, areas && AREAS_SUBCOLLECTION, areas && OBJECTS_SUBCOLLECTION].filter(Boolean);
  for (const part of parts) {
    const snap = await getDocs(collection(db, SESSIONS_COLLECTION, fromId, part));
    for (let i = 0; i < snap.docs.length; i += 400) {
      const batch = writeBatch(db);
      // O mesmo id mantém ligadas as áreas presas a um token.
      snap.docs.slice(i, i + 400).forEach((d) =>
        batch.set(doc(db, SESSIONS_COLLECTION, toId, part, d.id), {
          ...d.data(),
          ...(part === OBJECTS_SUBCOLLECTION ? { opened: false, openedAt: 0, visibleTo: [] } : {}),
        })
      );
      await batch.commit();
    }
  }
}

/**
 * Cria uma nova sessão de mapa. Quem cria é o mestre.
 * @param {string} gmUsername
 * @param {object} [options]
 * @returns {Promise<string>} sessionId
 */
export async function createSession(gmUsername, options = {}) {
  const {
    name = "Sessão",
    mapSequence = [],
    selectedImageIds = [],
    selectedSoundIds = [],
    customId = "",
    campaignId = "",
    shelved = false,
    sceneFog = {},
  } = options;

  const sequence = (mapSequence?.length ? mapSequence : [{ name }]).map(normalizeScene);
  const payload = {
    gmUsername,
    name: name || "Sessão",
    mapSequence: sequence,
    sceneFog,
    ...sceneSwitchPatch({ mapSequence: sequence, sceneFog, fogCells: sceneFog[0] || [] }, 0),
    selectedImageIds,
    selectedSoundIds,
    campaignId,
    shelved,
    used: !shelved,
    openedAt: shelved ? 0 : Date.now(),
    systemId: system.id,
    systemName: system.name,
    roundTracker: { currentRound: 1, currentTurnIndex: 0, turnOrder: [] },
    createdAt: serverTimestamp(),
    lastActiveAt: serverTimestamp(),
  };

  const wantedId = sanitizeSessionId(customId);
  if (wantedId) {
    if (wantedId.length < 3) {
      throw new Error("O código da sessão precisa ter pelo menos 3 caracteres.");
    }
    const existing = await getDoc(doc(db, SESSIONS_COLLECTION, wantedId));
    if (existing.exists()) {
      throw new Error("Já existe uma sessão com esse código/URL. Escolha outro.");
    }
    await setDoc(doc(db, SESSIONS_COLLECTION, wantedId), payload);
    return wantedId;
  }

  const ref = await addDoc(collection(db, SESSIONS_COLLECTION), payload);
  return ref.id;
}

/**
 * Busca os dados da sessão (uma vez). Remove se expirada.
 */
export async function getSession(sessionId) {
  const snap = await getDoc(doc(db, SESSIONS_COLLECTION, sessionId));
  if (!snap.exists()) return null;
  const data = { id: snap.id, ...snap.data() };
  if (isSessionExpired(data)) {
    await closeSession(data).catch(console.error);
    return null;
  }
  return data;
}

/**
 * Inscreve em tempo real nos dados da sessão.
 */
export function subscribeSession(sessionId, callback, onError) {
  if (!sessionId) return () => {};
  return onSnapshot(
    doc(db, SESSIONS_COLLECTION, sessionId),
    (snap) => {
      if (!snap.exists()) {
        callback(null);
        return;
      }
      // Sem a estimativa, a hora que acabou de ser enviada chega vazia e a sessão pareceria vencida.
      const data = { id: snap.id, ...snap.data({ serverTimestamps: "estimate" }) };
      if (isSessionExpired(data)) {
        closeSession(data)
          .then(() => callback(null))
          .catch((err) => {
            console.error(err);
            callback(null);
          });
        return;
      }
      callback(data);
    },
    (err) => {
      console.error("subscribeSession error:", err);
      if (onError) onError(err);
      else callback(null);
    }
  );
}

/** Campos gravados como vieram. */
const PLAIN_FIELDS = [
  "mapSequence",
  "selectedImageIds",
  "selectedSoundIds",
  "roundTracker",
  "lastAirBreak",
  "lastPing",
  "pauseRequest",
  "paused",
  "backgroundImageId",
  "sceneFog",
  "fogCells",
  "music",
  "soundEffect",
  "handout",
  "presentation",
  "awards",
  "campaignId",
  "recording",
  "recordingPending",
];

/**
 * Atualiza campos da sessão (mestre).
 */
export async function updateSession(sessionId, data) {
  const sessionRef = doc(db, SESSIONS_COLLECTION, sessionId);
  const update = {};
  if (data.mapWidth !== undefined) update.mapWidth = Number(data.mapWidth);
  if (data.mapHeight !== undefined) update.mapHeight = Number(data.mapHeight);
  if (data.name !== undefined) update.name = data.name;
  if (data.backgroundImageUrl !== undefined) update.backgroundImageUrl = data.backgroundImageUrl;
  if (data.currentMapIndex !== undefined) update.currentMapIndex = Number(data.currentMapIndex);
  PLAIN_FIELDS.forEach((key) => {
    if (data[key] !== undefined) update[key] = data[key];
  });
  if (Object.keys(update).length === 0) return;
  await updateDoc(sessionRef, update);
}

/** Entra numa cena: mapa, névoa e trilha dela. */
export async function switchSessionMap(session, index) {
  const patch = sceneSwitchPatch(session, index);
  if (!patch) return;
  await updateSession(session.id, patch);
  logSessionEvent(session.id, "scene", session.mapSequence[patch.currentMapIndex].name || "Cena", { visibility: "gm" });
}

export async function updateRoundTracker(sessionId, roundTracker) {
  await updateSession(sessionId, { roundTracker });
}

export function subscribeTokens(sessionId, callback) {
  const tokensCol = collection(db, SESSIONS_COLLECTION, sessionId, TOKENS_SUBCOLLECTION);
  return onSnapshot(tokensCol, (snap) => {
    const tokens = snap.docs.map((d) => ({
      id: d.id,
      ...d.data(),
      x: Number(d.data().x) || 0,
      y: Number(d.data().y) || 0,
    }));
    callback(tokens);
  });
}

/** Célula livre mais perto de (x, y), para um token novo não cobrir outro. */
export function nearestFreeCell(x, y, tokens, width, height) {
  const taken = (cx, cy) =>
    tokens.some((t) => cx >= t.x && cx < t.x + (t.width || 1) && cy >= t.y && cy < t.y + (t.height || 1));
  for (let r = 0; r < Math.max(width, height); r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const cx = x + dx;
        const cy = y + dy;
        if (cx >= 0 && cy >= 0 && cx < width && cy < height && !taken(cx, cy)) return { x: cx, y: cy };
      }
    }
  }
  return { x, y };
}

export async function addToken(sessionId, data) {
  const tokensCol = collection(db, SESSIONS_COLLECTION, sessionId, TOKENS_SUBCOLLECTION);
  const mapIndex = Number(data.mapIndex) || 0;
  const [session, existing] = await Promise.all([getDoc(doc(db, SESSIONS_COLLECTION, sessionId)), getDocs(tokensCol)]);
  const map = session.data() || {};
  const cell = nearestFreeCell(
    Number(data.x) || 0,
    Number(data.y) || 0,
    existing.docs.map((d) => d.data()).filter((t) => (Number(t.mapIndex) || 0) === mapIndex),
    map.mapWidth || 20,
    map.mapHeight || 15
  );
  const ref = await addDoc(tokensCol, {
    ownerUsername: data.ownerUsername,
    characterId: data.characterId,
    characterName: data.characterName || "Personagem",
    ...cell,
    width: Math.max(1, Number(data.width) || 1),
    height: Math.max(1, Number(data.height) || 1),
    color: data.color || "#6b7280",
    mapIndex,
    image: data.image || "",
    ...(data.sheetId ? { sheetId: data.sheetId } : {}),
    ...(data.maxHp ? { hp: Number(data.hp ?? data.maxHp), maxHp: Number(data.maxHp) } : {}),
  });
  return ref.id;
}

export async function getToken(sessionId, tokenId) {
  const snap = await getDoc(doc(db, SESSIONS_COLLECTION, sessionId, TOKENS_SUBCOLLECTION, tokenId));
  return snap.exists() ? { ...snap.data(), id: snap.id } : null;
}

export async function updateToken(sessionId, tokenId, data) {
  const tokenRef = doc(db, SESSIONS_COLLECTION, sessionId, TOKENS_SUBCOLLECTION, tokenId);
  const update = {};
  if (data.x !== undefined) update.x = Number(data.x);
  if (data.y !== undefined) update.y = Number(data.y);
  if (data.color !== undefined) update.color = String(data.color);
  if (data.characterName !== undefined) update.characterName = String(data.characterName);
  if (data.hp !== undefined) update.hp = Math.max(0, Number(data.hp) || 0);
  if (data.maxHp !== undefined) update.maxHp = Math.max(0, Number(data.maxHp) || 0);
  if (data.effects !== undefined) update.effects = data.effects;
  if (data.conditions !== undefined) update.conditions = data.conditions;
  if (data.width !== undefined) update.width = Math.max(1, Number(data.width) || 1);
  if (data.height !== undefined) update.height = Math.max(1, Number(data.height) || 1);
  if (Object.keys(update).length === 0) return;
  await updateDoc(tokenRef, update);
}

export async function deleteToken(sessionId, tokenId) {
  const tokenRef = doc(db, SESSIONS_COLLECTION, sessionId, TOKENS_SUBCOLLECTION, tokenId);
  await deleteDoc(tokenRef);
}

export async function hasTokenInSession(sessionId, ownerUsername, characterId) {
  const tokensCol = collection(db, SESSIONS_COLLECTION, sessionId, TOKENS_SUBCOLLECTION);
  const snap = await getDocs(tokensCol);
  return snap.docs.some((d) => {
    const data = d.data();
    if (data.ownerUsername !== ownerUsername) return false;
    if (characterId != null && data.characterId !== characterId) return false;
    return true;
  });
}

export function subscribeAreas(sessionId, callback) {
  const areasCol = collection(db, SESSIONS_COLLECTION, sessionId, AREAS_SUBCOLLECTION);
  return onSnapshot(areasCol, (snap) => {
    const areas = snap.docs.map((d) => {
      const data = d.data();
      const cells = Array.isArray(data.cells) ? data.cells.map((c) => ({ x: Number(c.x) || 0, y: Number(c.y) || 0 })) : [];
      return {
        id: d.id,
        name: data.name || "",
        type: data.type || "freeform",
        cells,
        color: data.color || "#6366f180",
        center: data.center || null,
        radius: data.radius ?? null,
        anchoredTo: data.anchoredTo || null,
        zoneEffect: data.zoneEffect || null,
        kind: data.kind || "area",
        mapIndex: data.mapIndex ?? null,
      };
    });
    callback(areas);
  });
}

export async function addArea(sessionId, data) {
  const areasCol = collection(db, SESSIONS_COLLECTION, sessionId, AREAS_SUBCOLLECTION);
  const ref = await addDoc(areasCol, {
    name: data.name || "Área",
    type: data.type || "freeform",
    cells: data.cells || [],
    color: data.color || "#6366f180",
    center: data.center || null,
    radius: data.radius ?? null,
    anchoredTo: data.anchoredTo || null,
    zoneEffect: data.zoneEffect || null,
    kind: data.kind || "area",
    mapIndex: data.mapIndex ?? null,
  });
  return ref.id;
}

export async function updateArea(sessionId, areaId, data) {
  const areaRef = doc(db, SESSIONS_COLLECTION, sessionId, AREAS_SUBCOLLECTION, areaId);
  const update = {};
  for (const key of ["name", "type", "cells", "color", "center", "radius", "anchoredTo", "zoneEffect", "kind"]) {
    if (data[key] !== undefined) update[key] = data[key];
  }
  if (Object.keys(update).length === 0) return;
  await updateDoc(areaRef, update);
}

export async function deleteArea(sessionId, areaId) {
  const areaRef = doc(db, SESSIONS_COLLECTION, sessionId, AREAS_SUBCOLLECTION, areaId);
  await deleteDoc(areaRef);
}

export async function updateFogCells(sessionId, fogCells) {
  const sessionRef = doc(db, SESSIONS_COLLECTION, sessionId);
  await updateDoc(sessionRef, { fogCells: fogCells || [] });
}
