/** Uma cena é um mapa da sessão com o que o mestre separou para ela. */
export const TRACK_MODES = [
  { id: "loop", label: "Repetir" },
  { id: "next", label: "Seguir para a próxima da cena" },
  { id: "once", label: "Tocar uma vez" },
];

const ids = (list) => (Array.isArray(list) ? list.filter(Boolean) : []);

export function normalizeScene(scene = {}, index = 0) {
  return {
    name: String(scene.name || "").trim() || `Cena ${index + 1}`,
    mapWidth: Math.max(5, Math.min(50, Number(scene.mapWidth) || 20)),
    mapHeight: Math.max(5, Math.min(50, Number(scene.mapHeight) || 15)),
    backgroundImageUrl: scene.backgroundImageUrl || "",
    backgroundImageId: scene.backgroundImageId || "",
    imageIds: ids(scene.imageIds),
    soundIds: ids(scene.soundIds),
    creatureIds: ids(scene.creatureIds),
    trackId: scene.trackId || "", // "" mantém o que estiver tocando; "none" silencia
    trackMode: TRACK_MODES.some((m) => m.id === scene.trackMode) ? scene.trackMode : "loop",
  };
}

/** O que muda na sessão ao entrar numa cena. A névoa de cada cena fica guardada. */
export function sceneSwitchPatch(session, index) {
  const scenes = session?.mapSequence || [];
  const to = Math.max(0, Math.min(scenes.length - 1, Number(index) || 0));
  if (!scenes[to]) return null;
  const from = Number(session.currentMapIndex) || 0;
  const scene = normalizeScene(scenes[to], to);
  const fog = { ...session.sceneFog, [from]: session.fogCells || [] };
  return {
    currentMapIndex: to,
    mapWidth: scene.mapWidth,
    mapHeight: scene.mapHeight,
    backgroundImageUrl: scene.backgroundImageUrl,
    backgroundImageId: scene.backgroundImageId,
    sceneFog: fog,
    fogCells: fog[to] || [],
    ...(scene.trackId ? { music: scene.trackId === "none" ? null : startTrack(scene.trackId, scene.trackMode, session.music) } : {}),
  };
}

/** Trilha que começa agora, com o volume que já estava em uso. */
export const startTrack = (soundId, mode, current) => ({
  soundId,
  mode: mode || current?.mode || "loop",
  volume: current?.volume ?? 0.6,
  at: Date.now(),
});

/** Próxima trilha da lista, voltando ao começo. */
export function nextTrackId(soundIds, currentId) {
  if (!soundIds?.length) return "";
  return soundIds[(soundIds.indexOf(currentId) + 1) % soundIds.length];
}

/** Imagens ou sons à mão: os da cena, ou os da sessão, ou a biblioteca toda. */
export function availableMedia(items, sceneIds, sessionIds) {
  const wanted = sceneIds?.length ? sceneIds : sessionIds;
  const picked = wanted?.length ? items.filter((i) => wanted.includes(i.id)) : [];
  return picked.length ? picked : items;
}
