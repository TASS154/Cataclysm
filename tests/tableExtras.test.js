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
  cacheDir: join(tmpdir(), "cataclysm-vite-test-extras"),
  optimizeDeps: { noDiscovery: true, include: [] },
});
after(() => vite.close());
const load = (path) => vite.ssrLoadModule(path);
const loot = await load("/src/utils/loot.js");
const objects = await load("/src/services/objectService.js");
const combat = await load("/src/services/combatActions.js");
const { undoLast } = await load("/src/services/undoStore.js");
const { turnClocks } = await load("/src/utils/clocks.js");
const { buildAwards } = await load("/src/utils/awards.js");
const { mergeSheet } = await load("/src/utils/sheetSync.js");
const dice = await load("/src/dice/diceSets.js");
const diceService = await load("/src/services/diceSetService.js");
const { faceOutline } = await load("/src/dice/faces.js");
const { getSolid } = await load("/src/dice/solids.js");
const { checkAbility, runAbility } = await load("/src/utils/abilityUse.js");
const { ABILITY_TYPES, getResource } = await load("/src/utils/rampageRules.js");

const read = (path) => JSON.parse(store.get(`rpg-local-db:${path}`) || "null");
const write = (path, data) => store.set(`rpg-local-db:${path}`, JSON.stringify(data));
const ANA = "users/ana/characters/a";
const BIA = "users/bia/characters/b";
const sword = { name: "Espada", quantity: 1, description: "", tags: [] };
const potion = { name: "Poção", quantity: 3, description: "Cura", tags: ["uso"] };
beforeEach(() => {
  store.clear();
  write(ANA, { name: "Ana", inventory: [sword, potion], coins: { ouro: 10 }, bars: { hp: 10 } });
  write(BIA, { name: "Bia", inventory: ["Corda"], coins: {}, bars: { hp: 10 } });
});

test("item passado sai de uma ficha e entra na outra, sem perder os antigos", async () => {
  const from = { username: "ana", characterId: "a" };
  const to = { username: "bia", characterId: "b" };
  await objects.passToSheet(from, potion, loot.toEntry({ ...potion, quantity: 2 }), to);
  assert.deepEqual(read(ANA).inventory, [sword, { ...potion, quantity: 1 }]);
  assert.deepEqual(read(BIA).inventory.map((i) => [i.name, i.quantity]), [["Corda", 1], ["Poção", 2]]);

  // O mesmo item junta na pilha.
  await objects.passToSheet(from, { ...potion, quantity: 1 }, loot.toEntry({ ...potion, quantity: 1 }), to);
  assert.deepEqual(read(ANA).inventory, [sword]);
  assert.equal(read(BIA).inventory[1].quantity, 3);
});

test("ninguém passa o que não tem, e nada muda quando falha", async () => {
  const before = [read(ANA), read(BIA)];
  const from = { username: "ana", characterId: "a" };
  const coin = { name: "Ouro", coin: "ouro", quantity: 11 };
  await assert.rejects(objects.passToSheet(from, coin, loot.toEntry(coin), { username: "bia", characterId: "b" }));
  await assert.rejects(objects.passToSheet(from, sword, loot.toEntry(sword), { username: "bia", characterId: "sumiu" }));
  assert.deepEqual([read(ANA), read(BIA)], before);

  await objects.passToSheet(from, coin, loot.toEntry({ ...coin, quantity: 4 }), { username: "bia", characterId: "b" });
  assert.equal(read(ANA).coins.ouro, 6);
  assert.equal(read(BIA).coins.ouro, 4);
});

test("objeto pego some do mapa; baú vazio fica; o segundo a pegar recebe aviso", async () => {
  const entry = loot.toEntry({ name: "Chave" });
  const item = await objects.addObject("s", { name: "Chave", items: [entry] });
  await objects.takeFromObject("s", item.id, entry.id, 1, "ana", "a");
  assert.equal(read(`sessions/s/objects/${item.id}`), null);
  await assert.rejects(objects.takeFromObject("s", item.id, entry.id, 1, "bia", "b"), /pegou primeiro/);
  assert.equal(read(BIA).inventory.length, 1);

  const chest = await objects.addObject("s", { kind: "chest", items: [entry], opened: true });
  await objects.takeFromObject("s", chest.id, entry.id, 1, "bia", "b");
  assert.deepEqual(read(`sessions/s/objects/${chest.id}`).items, []);
});

test("objeto escondido só aparece para o mestre e para quem passou no teste", async () => {
  const { id } = await objects.addObject("s", { hidden: true });
  await objects.revealObject("s", id, "ana");
  const object = read(`sessions/s/objects/${id}`);
  assert.equal(loot.canSeeObject(object, "ana", false), true);
  assert.equal(loot.canSeeObject(object, "bia", false), false);
  assert.equal(loot.canSeeObject(object, "mestre", true), true);
  assert.equal(loot.canTakeFrom({ kind: "chest", opened: false }), false);
});

test("desfazer devolve a vida sem apagar o que veio depois", async () => {
  await combat.changeSheetHp("s", "ana", "a", 4);
  assert.equal(read(ANA).bars.hp, 6);
  write(ANA, { ...read(ANA), bars: { hp: 5 } });
  await undoLast(combat.sheetUndoKey("ana", "a"));
  assert.equal(read(ANA).bars.hp, 9);
  await undoLast(combat.sheetUndoKey("ana", "a"));
  assert.equal(read(ANA).bars.hp, 9);
});

test("relógio enche até o fim e avisa uma vez só", () => {
  const list = [{ id: "r", triggerType: "clock", segments: 4, filled: 3 }, { id: "x", triggerType: "round" }];
  const full = turnClocks(list, () => true, 1);
  assert.equal(full.reminders[0].fired, true);
  assert.equal(full.filled.length, 1);
  assert.equal(full.reminders[1], list[1]);
  const again = turnClocks(full.reminders, () => true, 1);
  assert.equal(again.filled.length, 0);
  assert.equal(again.reminders[0].filled, 4);
  assert.equal(turnClocks(again.reminders, () => true, -1).reminders[0].fired, false);
});

test("prêmios ignoram o mestre e as rolagens secretas", () => {
  const roll = (roller, natural, extra) => ({ kind: "roll", roller, natural, total: natural, visibility: "all", timestamp: 1, ...extra });
  const awards = buildAwards(
    [roll("ana", 20), roll("bia", 1), roll("bia", 5), roll("mestre", 20), roll("bia", 20, { visibility: "gm" })],
    { gmUsername: "mestre" }
  );
  const who = Object.fromEntries(awards.map((a) => [a.id, a.who]));
  assert.deepEqual(who.king, ["ana"]);
  assert.deepEqual(who.unlucky, ["bia"]);
  assert.deepEqual(who.roller, ["bia"]);
  assert.deepEqual(buildAwards([]), []);
});

test("conjunto de dados é salvo, usado e apagado", async () => {
  const id = await diceService.saveDiceSet("ana", { name: " ", color: "vermelho", material: "nada", art: { d20: "data:image/png;base64,AA", d7: "x" } });
  await diceService.chooseDiceSet("ana", id);
  const saved = read(`users/ana/diceSets/${id}`);
  assert.equal(saved.name, "Meus dados");
  assert.equal(saved.color, "#8b6cf0");
  assert.deepEqual(Object.keys(saved.art), ["d20"]);
  assert.equal(read("users/ana/preferences/dice").setId, id);
  await diceService.deleteDiceSet("ana", id);
  assert.equal(read(`users/ana/diceSets/${id}`), null);
});

test("contorno da face cabe na área de desenho em todos os dados", () => {
  for (const die of dice.ART_DICE.slice(1)) {
    const solid = getSolid(Number(die.slice(1)));
    const points = faceOutline(solid, solid.faces[0]);
    assert.ok(points.length >= 3, die);
    assert.ok(points.flat().every((n) => Math.abs(n) <= 1.0001), die);
  }
});

test("habilidade sem recurso não é usada; com recurso, rola e desconta", () => {
  const type = ABILITY_TYPES.find((t) => getResource(t.resource));
  const key = getResource(type.resource).key;
  const ability = { title: "Golpe", type: type.value, cost: 5, damage: "1d6" };
  const sheet = { level: 1, bars: { [key]: 4 }, characterInfo: {} };
  const rolls = [];
  let saved = null;
  const use = (s, ok = true) =>
    runAbility({ sheet: s, ability, stats: {}, roll: (f) => (rolls.push(f), ok), commit: (next) => (saved = next) });
  assert.ok(checkAbility(sheet, ability).problem);
  assert.ok(use(sheet));
  assert.deepEqual(rolls, []);
  const rich = { ...sheet, bars: { [key]: 1000 } };
  assert.equal(use(rich, false), "");
  assert.equal(saved, null); // dados ainda na mesa: nada é gasto
  assert.equal(use(rich), "");
  assert.equal(saved.bars[key], 995);
});

test("item recebido não apaga o que o jogador mudou ao mesmo tempo", () => {
  const base = { inventory: [sword, potion] };
  const local = { inventory: [{ ...sword, name: "Espada longa" }, potion] };
  const remote = { inventory: [sword, potion, { ...sword, name: "Chave" }] };
  assert.deepEqual(mergeSheet(base, local, remote).inventory.map((i) => i.name), ["Espada longa", "Poção", "Chave"]);
  // O que o outro lado levou embora não volta.
  assert.deepEqual(mergeSheet(base, local, { inventory: [sword] }).inventory.map((i) => i.name), ["Espada longa"]);
});
