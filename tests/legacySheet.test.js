import test, { after } from "node:test";
import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "vite";

// Simula o navegador de quem escolheu cada sistema de regras.
async function load(systemId) {
  globalThis.localStorage = { getItem: (k) => (k === "rpgSystem" ? systemId : null) };
  const vite = await createServer({
    server: { middlewareMode: true, hmr: false, watch: null },
    appType: "custom",
    logLevel: "error",
    cacheDir: join(tmpdir(), `cataclysm-vite-legacy-${systemId}`),
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  after(() => vite.close());
  return {
    ...(await vite.ssrLoadModule("/src/utils/sheetModel.js")),
    ...(await vite.ssrLoadModule("/src/utils/sheetSync.js")),
  };
}
const cataclysm = await load("cataclysm");
const exemplo = await load("exemplo");

const pick = (stats, keys) => Object.fromEntries(keys.map((k) => [k, stats[k]]));

test("atributos antigos viram os novos, em português ou inglês", () => {
  const pt = cataclysm.buildUpdatedSheet({ stats: { for: 6, con: 3, des: 7, int: 3, sab: 4, car: 11 } });
  const en = cataclysm.buildUpdatedSheet({ stats: { str: 6, con: 3, dex: 7, int: 3, wis: 4, cha: 11 } });
  const expected = { fis: 5, des: 7, men: 4, car: 11 };
  assert.deepEqual(pick(pt.stats, Object.keys(expected)), expected);
  assert.deepEqual(pick(en.stats, Object.keys(expected)), expected);
});

test("valores já convertidos não são recalculados", () => {
  const { stats } = cataclysm.buildUpdatedSheet({ stats: { fis: 9, men: 0, des: 2, car: 1, for: 1, con: 1, int: 8, dex: 5 } });
  assert.deepEqual(pick(stats, ["fis", "men", "des", "car"]), { fis: 9, men: 0, des: 2, car: 1 });
});

test("editar a ficha em outro sistema não apaga os atributos dela", () => {
  const saved = { id: "a", stats: { fis: 9, des: 2, men: 4, car: 1, inata: 3, arteDivina: 2, magica: 5 }, bars: { hp: 30, maxHp: 40, inata: 7 } };
  const open = exemplo.buildUpdatedSheet(saved);
  const patch = exemplo.diffSheet(open, { ...open, stats: { ...open.stats, des: 3 } });
  assert.deepEqual(Object.keys(patch), ["stats"]);
  const back = cataclysm.buildUpdatedSheet({ ...saved, ...patch });
  assert.deepEqual(pick(back.stats, Object.keys(saved.stats)), { ...saved.stats, des: 3 });
  assert.equal(back.bars.inata, 7);
});

test("item antigo gravado como texto vira item com nome", () => {
  const { inventory } = cataclysm.buildUpdatedSheet({ inventory: ["Corda", { name: "Espada", quantity: 2 }] });
  assert.deepEqual(inventory.map((i) => i.name), ["Corda", "Espada"]);
});
