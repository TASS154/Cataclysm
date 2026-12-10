import test, { after } from "node:test";
import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "vite";

// O modelo da ficha depende do sistema de regras, que só o Vite sabe carregar.
const vite = await createServer({
  server: { middlewareMode: true, hmr: false, watch: null },
  appType: "custom",
  logLevel: "error",
  cacheDir: join(tmpdir(), "cataclysm-vite-test"),
  optimizeDeps: { noDiscovery: true, include: [] },
});
after(() => vite.close());
const { applyLongRest, getFocus, withFocus } = await vite.ssrLoadModule("/src/utils/sheetModel.js");
const { RESOURCES, getBarMaxes } = await vite.ssrLoadModule("/src/utils/rampageRules.js");

function healthy(extra) {
  const sheet = { bars: {}, effects: [], ...extra };
  const maxes = getBarMaxes(sheet);
  RESOURCES.forEach((r) => (sheet.bars[r.key] = maxes[r.key]));
  return sheet;
}

test("descanso longo com uma Certeza guardada soma Inspiração e mantém a Certeza", () => {
  let sheet = healthy({ focusType: "certainty", focusPoints: 1 });
  sheet = applyLongRest(sheet);
  assert.deepEqual(getFocus(sheet), { certainty: 1, inspiration: 1 });
  for (let i = 0; i < 5; i++) sheet = applyLongRest(sheet);
  assert.deepEqual(getFocus(sheet), { certainty: 1, inspiration: 3 });
});

test("descanso longo ferido recupera as barras e não mexe na Certeza", () => {
  const sheet = { ...healthy({ focusType: "certainty", focusPoints: 1 }), effects: [{ name: "Veneno" }] };
  const rested = applyLongRest(sheet);
  assert.deepEqual(rested.effects, []);
  assert.deepEqual(getFocus(rested), { certainty: 1, inspiration: 0 });
});

test("gastar a Certeza devolve a Inspiração acumulada", () => {
  const sheet = withFocus({}, { certainty: 1, inspiration: 2 });
  assert.deepEqual(getFocus(withFocus(sheet, { ...getFocus(sheet), certainty: 0 })), { certainty: 0, inspiration: 2 });
  assert.deepEqual(getFocus({ focusType: "inspiration", focusPoints: 2 }), { certainty: 0, inspiration: 2 });
});

test("Cataclysm: travar e destravar não grava lockInfo na ficha", async () => {
  const { syncOverheatFlags, clearOverheatIfRecovered, canSpendResource } = await vite.ssrLoadModule("/src/utils/rampageRules.js");
  const locked = syncOverheatFlags({ level: 1, bars: { inata: 0 }, overheat: {} });
  assert.equal(canSpendResource(locked, "inata"), false);
  assert.equal("lockInfo" in locked, false);
  const freed = clearOverheatIfRecovered({ ...locked, bars: { inata: 100 } });
  assert.equal(canSpendResource(freed, "inata"), true);
  assert.equal("lockInfo" in freed, false);
});
