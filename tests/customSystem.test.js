import test, { after } from "node:test";
import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "vite";
import { compileFormula } from "../src/systems/formula.js";
import { TEMPLATES, buildPack, fillSystem, newKey, validateSystem } from "../src/systems/custom.js";

const calc = (text, values = {}) => compileFormula(text, Object.keys(values)).run(values);
const template = (id) => ({ ...TEMPLATES.find((t) => t.id === id).data, id: "sis-teste", name: "Teste" });

test("contas respeitam precedência, parênteses, vírgula decimal e acentos", () => {
  assert.equal(calc("2 + 3 * 4"), 14);
  assert.equal(calc("(2 + 3) × 4"), 20);
  assert.equal(calc("1,5 * nivel", { nivel: 3 }), 4);
  assert.equal(calc("NÍVEL * 10 - 1", { nivel: 2 }), 19);
  assert.equal(calc("max(3; min(10; 7)) + teto(0,2)"), 8);
  assert.equal(calc("-5 / 2"), -3);
  assert.equal(calc("1 / 0"), 0);
});

test("contas inválidas explicam o erro e nada é executado como código", () => {
  for (const bad of ["", "2 +", "2 3", "(1 + 2", "XYZ", "alert(1)", "constructor(1)", "1; 2", "a.b", "* 2"]) {
    assert.ok(compileFormula(bad, ["FOR"]).error, bad);
  }
});

test("os modelos prontos são válidos", () => {
  TEMPLATES.forEach((t) => assert.deepEqual(validateSystem(template(t.id)), [], t.id));
});

test("validação aponta sigla repetida, com espaço, reservada e conta errada", () => {
  const data = fillSystem({
    name: "X",
    attributes: ["FOR", "for", "Arte Divina", "d20", "Nível"].map((label, i) => ({ key: `a${i}`, label })),
    derived: [{ key: "z", label: "Defesa", formula: "10 + ZZZ" }],
    levelUp: { points: 0 },
  });
  assert.equal(validateSystem(data).length, 5);
});

test("uma chave nova não repete as que já existem", () => {
  assert.equal(newKey("Força", [], "x"), "forca");
  assert.equal(newKey("Força", ["forca"], "x"), "forca2");
  assert.equal(newKey("HP", [], "x"), "hp2");
  assert.equal(newKey("🔥", [], "condicao"), "condicao");
});

test("o pacote calcula barras e valores pelo modificador", () => {
  const pack = buildPack(template("d20"));
  const sheet = { level: 5, stats: { for: 10, des: 16, con: 14, int: 8, sab: 10, car: 10 } };
  const stat = (k) => sheet.stats[k];
  assert.equal(pack.sheet.rollValue(8), -1);
  assert.equal(pack.sheet.derived[0].compute(sheet, stat), 13);
  assert.equal(pack.sheet.derived[1].compute(sheet, stat), 3);
  assert.equal(pack.sheet.resources[1].defaultMax(sheet), 19);
  assert.deepEqual(pack.sheet.newSheet.bars, { hp: 8, maxHp: 8, mana: 4 });
});

async function load(data) {
  const stored = { rpgSystem: data.id, rpgSystemData: JSON.stringify(data) };
  globalThis.localStorage = { getItem: (k) => stored[k] ?? null };
  const vite = await createServer({
    server: { middlewareMode: true, hmr: false, watch: null },
    appType: "custom",
    logLevel: "error",
    cacheDir: join(tmpdir(), "cataclysm-vite-custom"),
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  after(() => vite.close());
  return {
    ...(await vite.ssrLoadModule("/src/utils/sheetModel.js")),
    ...(await vite.ssrLoadModule("/src/utils/rampageRules.js")),
    ...(await vite.ssrLoadModule("/src/systems/index.js")),
  };
}
const simple = await load(template("simples"));

test("sem dado de vida, subir de nível segue a conta e dá para desfazer", () => {
  assert.equal(simple.system.name, "Teste");
  const before = simple.buildUpdatedSheet({ id: "a", level: 1, bars: { hp: 12 }, stats: { cor: 0 } });
  assert.equal(simple.getBarMaxes(before).hp, 15);
  const { sheet, snapshot } = simple.applyLevelUpHp({ ...before, stats: { ...before.stats, cor: 1 } }, 1, 2, { rolls: [] });
  assert.equal(simple.getBarMaxes(sheet).hp, 22);
  assert.equal(sheet.bars.hp, 17);
  const undone = simple.undoLastLevelUp({ ...sheet, levelUpHistory: [{ ...snapshot, deltas: { cor: 1 } }] }).sheet;
  assert.equal(undone.bars.hp, 12);
  assert.equal(simple.getBarMaxes(undone).hp, 15);
});

test("fichas antigas, sem sistema anotado, são do Cataclysm", () => {
  assert.equal(simple.isFromActiveSystem({}), false);
  assert.equal(simple.isFromActiveSystem({ systemId: "sis-teste" }), true);
});
