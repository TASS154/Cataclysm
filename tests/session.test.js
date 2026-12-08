import test, { after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "vite";

// Banco local de verdade, com um localStorage em memória.
const store = new Map();
globalThis.localStorage = new Proxy(
  {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  },
  { ownKeys: () => [...store.keys()], getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }) }
);

const vite = await createServer({
  mode: "localdb",
  server: { middlewareMode: true, hmr: false, watch: null },
  appType: "custom",
  logLevel: "error",
  cacheDir: join(tmpdir(), "cataclysm-vite-test-session"),
  optimizeDeps: { noDiscovery: true, include: [] },
});
after(() => vite.close());
const sessions = await vite.ssrLoadModule("/src/services/sessionService.js");
const { saveSessionRoll, logSessionEvent } = await vite.ssrLoadModule("/src/services/sessionRollService.js");
const { createCampaign, joinCampaign, listCampaigns } = await vite.ssrLoadModule("/src/services/campaignService.js");
const { buildDiary } = await vite.ssrLoadModule("/src/utils/diary.js");
const { nextTrackId, sceneSwitchPatch } = await vite.ssrLoadModule("/src/utils/scenes.js");
const { SESSION_IDLE_MS, isSessionExpired, onlineNames } = sessions;

const read = (path) => JSON.parse(store.get(`rpg-local-db:${path}`) || "null");
const write = (path, data) => store.set(`rpg-local-db:${path}`, JSON.stringify(data));
const paths = (start) => [...store.keys()].filter((k) => k.startsWith(`rpg-local-db:${start}`));
const now = 1_800_000_000_000;
beforeEach(() => store.clear());

test("sessão se encerra só depois de 6 horas sem ninguém", () => {
  assert.equal(SESSION_IDLE_MS, 6 * 3600 * 1000);
  const old = now - 48 * 3600 * 1000;
  assert.equal(isSessionExpired({ createdAt: old, lastActiveAt: now - 5.9 * 3600 * 1000 }, now), false);
  assert.equal(isSessionExpired({ createdAt: old, lastActiveAt: now - 6 * 3600 * 1000 }, now), true);
  assert.equal(isSessionExpired({ createdAt: now - 3600 * 1000 }, now), false);
  assert.equal(isSessionExpired({ createdAt: old, lastActiveAt: old, shelved: true }, now), false);
});

test("lista só quem deu sinal há pouco", () => {
  const presence = { a: { name: "Ana", at: now - 60_000 }, b: { name: "Beto", at: 0 }, c: { name: "Caio", at: now - 3600_000 } };
  assert.deepEqual(onlineNames({ presence }, now), ["Ana"]);
});

const age = (id) => write(`sessions/${id}`, { ...read(`sessions/${id}`), createdAt: 1, lastActiveAt: 1 });

test("sessão vencida sem campanha é apagada; com campanha, vai para a gaveta com o diário", async () => {
  const campaignId = await createCampaign("mestre", "Cinzas");
  const loose = await sessions.createSession("mestre", { name: "Avulsa" });
  const kept = await sessions.createSession("mestre", { name: "Capítulo 1", campaignId });
  await sessions.addToken(kept, { ownerUsername: "ana", characterId: "a", characterName: "Aria", x: 1, y: 1 });
  await logSessionEvent(kept, "down", "Goblin caiu.");
  age(loose);
  age(kept);

  assert.deepEqual(await sessions.listOpenSessions(), []);
  await new Promise((done) => setTimeout(done, 50)); // o encerramento segue em segundo plano
  assert.equal(paths(`sessions/${loose}`).length, 0);
  assert.equal(read(`sessions/${kept}`).shelved, true);
  assert.equal(paths(`sessions/${kept}/tokens/`).length, 1);
  const diary = paths(`campaigns/${campaignId}/entries/`);
  assert.equal(diary.length, 1);

  // Encerrar de novo não apaga o que o mestre escreveu.
  const path = diary[0].slice("rpg-local-db:".length);
  write(path, { ...read(path), text: "Notas do mestre", shared: true });
  await sessions.closeSession({ id: kept, ...read(`sessions/${kept}`) });
  assert.equal(read(path).text, "Notas do mestre");
  assert.equal(read(path).shared, true);
});

test("sessão planejada fica escondida até ser aberta", async () => {
  const id = await sessions.createSession("mestre", { name: "Planejada", shelved: true });
  age(id);
  assert.deepEqual(await sessions.listOpenSessions(), []);
  assert.equal((await sessions.listGmSessions("mestre"))[0].id, id);
  await sessions.openShelvedSession(id);
  assert.equal((await sessions.listOpenSessions())[0].id, id);
});

test("nova sessão aproveita tokens e áreas de outra", async () => {
  const from = await sessions.createSession("mestre", {});
  const to = await sessions.createSession("mestre", {});
  await sessions.addToken(from, { ownerUsername: "mestre", characterId: "npc-1", x: 2, y: 2 });
  await sessions.addArea(from, { name: "Fogo", cells: [{ x: 1, y: 1 }] });
  await sessions.copySessionContents(from, to, { tokens: false, areas: true });
  assert.equal(paths(`sessions/${to}/tokens/`).length, 0);
  assert.equal(paths(`sessions/${to}/areas/`).length, 1);
});

test("cada cena guarda a própria névoa e traz a própria trilha", () => {
  const session = {
    currentMapIndex: 0,
    fogCells: [{ x: 1, y: 1 }],
    music: { soundId: "a", mode: "loop", volume: 0.3, at: 1 },
    mapSequence: [{ name: "Vila" }, { name: "Cripta", trackId: "b", trackMode: "next" }, { name: "Vazio", trackId: "none" }],
  };
  const crypt = sceneSwitchPatch(session, 1);
  assert.deepEqual(crypt.fogCells, []);
  assert.equal(crypt.music.soundId, "b");
  assert.equal(crypt.music.volume, 0.3);
  const back = sceneSwitchPatch({ ...session, ...crypt }, 0);
  assert.deepEqual(back.fogCells, [{ x: 1, y: 1 }]);
  assert.equal("music" in back, false);
  assert.equal(sceneSwitchPatch(session, 2).music, null);
  assert.equal(nextTrackId(["a", "b"], "b"), "a");
});

test("diário conta os momentos marcantes e esconde rolagens secretas", () => {
  const roll = (extra) => ({ kind: "roll", visibility: "all", characterName: "Aria", diceString: "1d20", timestamp: now, total: 5, ...extra });
  const text = buildDiary([
    roll({ natural: 20, total: 24 }),
    roll({ natural: 1, characterName: "Vilão", visibility: "gm" }),
    { kind: "event", type: "down", text: "Goblin caiu.", timestamp: now + 5_400_000 },
  ]);
  assert.match(text, /1h30 de jogo/);
  assert.match(text, /Aria tirou 20 natural/);
  assert.match(text, /Goblin caiu/);
  assert.doesNotMatch(text, /Vilão/);
  assert.equal(buildDiary([]), "");
});

test("jogador só vê a campanha depois de participar", async () => {
  const id = await createCampaign("mestre", "Cinzas");
  assert.deepEqual(await listCampaigns("ana"), []);
  await joinCampaign(id, "ana");
  await joinCampaign(id, "ana");
  assert.deepEqual((await listCampaigns("ana"))[0].members, ["ana"]);
  await saveSessionRoll("", {});
});
