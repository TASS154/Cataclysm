import test, { after } from "node:test";
import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "vite";
import { compileFormula } from "../src/systems/formula.js";
import { TEMPLATES, buildPack, fillSystem, finishSystem, newKey, systemWarnings, validateSystem } from "../src/systems/custom.js";
import { diffSheet } from "../src/utils/sheetSync.js";

const calc = (text, values = {}) => compileFormula(text, Object.keys(values)).run(values);
const template = (id) => ({ ...TEMPLATES.find((t) => t.id === id).data, id: "sis-teste", name: "Teste" });
/** Sistema antigo no estilo d20: dado de vida no lugar da vida por nível. */
const oldD20 = () => ({
  ...template("d20"),
  resources: template("d20").resources.map((r) => ({ ...r, levelGain: "" })),
  levelUp: { points: 0, die: 8, hpAttribute: "con" },
});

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
  assert.equal(newKey("2 Mãos", [], "espaco"), "espaco2maos");
});

test("o pacote calcula barras e valores pelo modificador", () => {
  const pack = buildPack(oldD20());
  const sheet = { level: 5, stats: { for: 10, des: 16, con: 14, int: 8, sab: 10, car: 10 } };
  const stat = (k) => sheet.stats[k];
  assert.equal(pack.sheet.rollValue(8), -1);
  assert.equal(pack.sheet.derived[0].compute(sheet, stat), 13);
  assert.equal(pack.sheet.derived[1].compute(sheet, stat), 3);
  assert.equal(pack.sheet.resources[1].defaultMax(sheet), 19);
  assert.deepEqual(pack.sheet.newSheet.bars, { hp: 8, maxHp: 8, mana: 4 });
});

test("um arquivo estranho vira um sistema que abre, sem campos desconhecidos", () => {
  const data = finishSystem(
    fillSystem({
      name: 7,
      accent: "url(x)",
      invasor: { a: 1 },
      attributes: [null, "x", { key: "a.b", label: "FOR", initial: "3" }, { key: "for", label: "DES" }, { key: "for", label: "CON" }],
      skills: [{ label: "Luta", attribute: "sumiu" }],
      infoFields: [{ key: "dominantField", label: "Clã" }],
      resources: "nada",
      criticals: { 1: {} },
    })
  );
  assert.equal(data.name, "7");
  assert.equal(data.invasor, undefined);
  assert.match(data.accent, /^#/);
  assert.deepEqual(data.attributes.map((a) => a.key), ["for2", "for", "con"]);
  assert.equal(data.attributes[0].initial, 3);
  assert.equal(data.skills[0].attribute, "");
  assert.equal(data.infoFields[0].key, "cla");
  assert.equal(data.resources[0].key, "hp");
  assert.doesNotThrow(() => buildPack({ ...data, id: "x" }));
  assert.deepEqual(finishSystem(fillSystem(data)), data);
});

test("validação do dado de teste, dos pontos de sorte e dos resultados repetidos", () => {
  const tabs = (patch) => validateSystem({ ...template("d20"), ...patch }).map((e) => e.tab);
  assert.deepEqual(tabs({ test: "1d7" }), ["basico"]);
  assert.deepEqual(tabs({ test: "2d6" }), []);
  assert.deepEqual(tabs({ test: "2d6", focus: { inspiration: "Sorte", certainty: "Certeza", certaintyValue: 6 } }), ["jogo"]);
  assert.deepEqual(tabs({ focus: { inspiration: "Sorte", certainty: "Certeza", certaintyValue: 21 } }), ["jogo"]);
  assert.deepEqual(tabs({ criticals: [{ value: 1, title: "a" }, { value: 1, title: "b" }] }), ["jogo"]);
  assert.deepEqual(tabs({ lore: [{ title: "", text: "x" }] }), ["textos"]);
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
  assert.deepEqual(simple.getEffectiveStats(before), simple.getRollStats(before));
  assert.equal(simple.getEffectiveStats(before).cor, 0);
  const { sheet, snapshot } = simple.applyLevelUpHp({ ...before, stats: { ...before.stats, cor: 1 } }, 1, 2, { rolls: [] });
  assert.equal(simple.getBarMaxes(sheet).hp, 22);
  assert.equal(sheet.bars.hp, 17);
  const undone = simple.undoLastLevelUp({ ...sheet, levelUpHistory: [{ ...snapshot, deltas: { cor: 1 } }] }).sheet;
  assert.equal(undone.bars.hp, 12);
  assert.equal(simple.getBarMaxes(undone).hp, 15);
});

const raced = await load({ ...template("simples"), id: "sis-raca", name: "Raça",
  infoFields: [{ key: "race", label: "Raça" }],
  skills: [{ key: "luta", label: "Luta", attribute: "cor" }],
  choiceRules: [{ key: "y", field: "race", value: "yotun", bonuses: [
    { target: "atributo", key: "cor", formula: "NIVEL * 5" }, { target: "teste", key: "agi", formula: "3" },
    { target: "pericia", key: "luta", formula: "2" }, { target: "barraMax", key: "hp", formula: "4" } ] }] });

test("bônus de escolha entram nos atributos, testes, perícias e máximos", () => {
  const s = raced.buildUpdatedSheet({ id: "a", level: 2, stats: { cor: 1, agi: 0 }, characterInfo: { race: "Yotun" } });
  assert.equal(raced.getEffectiveStats(s).cor, 11);
  assert.equal(raced.getEffectiveStats(s).agi, 0);
  assert.equal(raced.getRollStats(s).agi, 3);
  assert.equal(raced.skillCheck("luta", s).bonus, 2);
  assert.equal(raced.getBarMaxes(s).hp, 10 + 11 * 2 + 2 * 5 + 4);
  const other = { ...s, characterInfo: { race: "Elfo" } };
  assert.equal(raced.getEffectiveStats(other).cor, 1);
});

test("editar o máximo da barra não soma o bônus duas vezes", () => {
  const s = raced.buildUpdatedSheet({ id: "a", level: 2, stats: { cor: 1 }, characterInfo: { race: "Yotun" } });
  const hp = raced.getResource("hp");
  assert.equal(raced.resourceBonus(hp, s), 4);
  const typed = 50;
  const edited = { ...s, bars: { ...s.bars, [hp.maxKey]: typed - raced.resourceBonus(hp, s) } };
  assert.equal(raced.resourceMax(hp, edited), typed);
});

test("iniciativa do mestre soma bônus de regra, mas não os modos", () => {
  const s = raced.buildUpdatedSheet({ id: "a", level: 2, stats: { cor: 1, agi: 0 }, characterInfo: { race: "Yotun" }, modes: [{ active: true, modifiers: { agi: 7 } }] });
  const stats = raced.getRuleRollStats(s);
  assert.equal(stats.cor, 11);
  assert.equal(stats.agi, 3);
  const plainSheet = simple.buildUpdatedSheet({ id: "b", level: 1, stats: { cor: 1 }, modes: [{ active: true, modifiers: { cor: 5 } }] });
  assert.equal(simple.getRuleRollStats(plainSheet).cor, 1);
});

test("fichas antigas, sem sistema anotado, são do Cataclysm", () => {
  assert.equal(simple.isFromActiveSystem({}), false);
  assert.equal(simple.isFromActiveSystem({ systemId: "sis-teste" }), true);
});

test("a cópia editável do Cataclysm dá os mesmos números que o pacote original", () => {
  const original = simple.PACKS.cataclysm;
  assert.deepEqual(validateSystem(original.data), []);
  const copy = buildPack({ ...JSON.parse(JSON.stringify(finishSystem(fillSystem(original.data)))), id: "copia" });
  const code = simple.normalizeSheetDef(original.sheet);
  const def = simple.normalizeSheetDef(copy.sheet);
  assert.deepEqual(def.attributes.map((a) => [a.key, a.core]), code.attributes.map((a) => [a.key, a.core]));
  assert.deepEqual(def.resources.map((r) => [r.key, r.maxKey, r.color, r.restOnRest, r.maxEditable]), code.resources.map((r) => [r.key, r.maxKey, r.color, r.restOnRest, r.maxEditable]));
  assert.deepEqual(def.abilityTypes.map((t) => [t.value, t.resource, t.fields]), code.abilityTypes.map((t) => [t.value, t.resource, t.fields]));
  assert.deepEqual(copy.dice.criticals, original.dice.criticals);
  for (let level = 1; level <= 20; level++) {
    const stats = { fis: level, des: 7, men: 3 };
    const sheet = { level, stats };
    const stat = (k) => stats[k] || 0;
    assert.equal(def.derived[0].compute(sheet, stat), code.derived[0].compute(sheet, stat), `CA no nível ${level}`);
    assert.equal(def.fieldDiscount(level), code.fieldDiscount(level), `desconto no nível ${level}`);
    code.resources.forEach((r, i) => {
      if (r.perLevel) assert.equal(def.resources[i].defaultMax(sheet), r.perLevel * level);
      if (r.turnRegenPerLevel) assert.equal(def.resources[i].turnRegen(sheet), r.turnRegenPerLevel * level);
    });
    assert.equal(copy.dice.special.test(level), original.dice.special.test(level));
  }
});

const percent = await load(template("percentual"));

test("em sistema de rolar abaixo, vantagem fica com o menor dado", () => {
  assert.deepEqual(percent.TEST, { count: 1, sides: 100, dice: "1d100", under: true });
  assert.equal(percent.testDice("advantage"), "2d100kl1");
  assert.equal(percent.testDice("disadvantage"), "2d100kh1");
  assert.equal(simple.testDice("advantage"), "2d20kh1");
  assert.deepEqual(percent.skillCheck("lutar", { skills: { lutar: 45 } }), { attributeKey: "puro", bonus: 45, title: "Lutar" });
});

test("formato novo sobrevive a fillSystem e ao JSON, e lock antigo é convertido", () => {
  const data = fillSystem({
    name: "X",
    attributes: [{ key: "for", label: "FOR" }],
    formulas: [{ key: "bonus", label: "BONUS", formula: "NIVEL * 5", round: "cima", lixo: 1 }],
    choiceRules: [{ key: "r1", field: "race", value: "Yotun", bonuses: [{ target: "atributo", key: "for", formula: "BONUS" }] }],
    rolls: [{ key: "cura", label: "Cura", formula: "2d8", targets: [{ bar: "hp", op: "somar" }] }],
    resources: [{ key: "hp", label: "Vida", max: "10", lock: true, levelGain: "1d8" }],
    infoFields: [{ key: "race", label: "Raça", type: "lista", options: ["Yotun", 3, ""] }],
  });
  assert.equal(data.formulas[0].lixo, undefined);
  assert.equal(data.formulas[0].round, "cima");
  assert.equal(data.choiceRules[0].bonuses[0].round, "baixo");
  assert.deepEqual(data.resources[0].lock.unlock, { type: "valor", amount: "MAX / 2" });
  assert.equal(data.resources[0].lock.on, true);
  assert.deepEqual(data.infoFields[0].options, ["Yotun", "3"]);
  assert.deepEqual(fillSystem(JSON.parse(JSON.stringify(data))), data);
});

test("validação: fórmula salva com ciclo, dado em campo de valor, alvo inexistente", () => {
  const base = { name: "X", attributes: [{ key: "for", label: "FOR" }], levelUp: { points: 0 } };
  const errs = (extra) => validateSystem({ ...base, ...extra }).map((e) => e.text).join("\n");
  assert.match(errs({ formulas: [{ label: "A", formula: "B" }, { label: "B", formula: "A + 1" }] }), /ciclo/i);
  assert.match(errs({ formulas: [{ label: "A", formula: "1d6" }] }), /não rola dados/);
  assert.match(errs({ choiceRules: [{ field: "nada", value: "x", bonuses: [] }] }), /campo/i);
  assert.match(errs({ choiceRules: [{ field: "race", value: "x", bonuses: [{ target: "atributo", key: "zzz", formula: "1" }] }] }), /atributo/i);
  assert.match(errs({ rolls: [{ label: "R", formula: "1d6", targets: [{ bar: "zzz", op: "somar" }] }] }), /barra/i);
  assert.equal(errs({ rolls: [{ label: "R", formula: "FORd6 + BONUS", targets: [{ bar: "hp", op: "somar" }] }], formulas: [{ label: "BONUS", formula: "NIVEL" }] }), "");
});

test("avisos: sigla que colide com NOMEdM e trava que não destrava", () => {
  const warn = (extra) => systemWarnings(fillSystem({ name: "X", levelUp: { points: 0 }, ...extra })).map((w) => w.text).join("\n");
  assert.match(warn({ attributes: [{ key: "a", label: "COND" }, { key: "b", label: "CON" }] }), /COND/);
  assert.match(warn({ resources: [{ key: "hp", label: "Vida", max: "10", lock: { on: true, onZero: "MAX", unlock: { type: "valor", amount: "MAX / 2" } } }] }), /destrava/i);
  assert.match(warn({ resources: [{ key: "hp", label: "Vida", max: "10", regen: "", lock: { on: true, regenWhileLocked: false, unlock: { type: "valor", amount: "MAX" } } }] }), /só o mestre/i);
});

test("sistema antigo continua válido e sem avisos novos", () => {
  const old = { ...oldD20(), resources: [{ key: "hp", label: "PV", max: "8", lock: true }] };
  assert.deepEqual(validateSystem(old), []);
});

test("subir de nível grava o que subiu, e fechar limpa", () => {
  const s1 = raced.buildUpdatedSheet({ id: "a", level: 1, stats: { cor: 1 }, characterInfo: { race: "Yotun" } });
  const s2 = raced.withBonusNotices(s1, { ...s1, level: 2 });
  assert.deepEqual(s2.pendingNotices, ["Subiu: COR +5 → +10 (Raça: Yotun)"]);
  assert.deepEqual(raced.withBonusNotices(s2, { ...s2 }).pendingNotices, s2.pendingNotices);
  assert.deepEqual(raced.dismissNotices(s2).pendingNotices, []);
  const removed = { ...s1, characterInfo: { race: "Opção que saiu da lista" } };
  assert.equal(raced.getEffectiveStats(removed).cor, 1);
});

const gained = await load({ ...template("simples"), id: "sis-vida", name: "Vida",
  resources: [{ key: "hp", label: "Vida", color: "bar-red", max: "10", levelGain: "CORd6 + 2" }] });

test("vida por nível rola a conta uma vez por nível com os valores finais", () => {
  const s = gained.buildUpdatedSheet({ id: "a", level: 1, bars: { hp: 10 }, stats: { cor: 2 } });
  const gains = gained.rollLevelUpGains({ ...s, stats: { ...s.stats, cor: 3 } }, 1, 3, () => 6);
  assert.equal(gains[0].rolls.length, 2);
  assert.equal(gains[0].gain, 2 * (3 * 6 + 2));
  const { sheet, snapshot } = gained.applyLevelUpHp({ ...s, stats: { ...s.stats, cor: 3 } }, 1, 3, { gains });
  assert.equal(sheet.bars.maxHp, 10 + 40);
  assert.equal(sheet.bars.hp, 50);
  const undone = gained.undoLastLevelUp({ ...sheet, levelUpHistory: [{ ...snapshot, deltas: { cor: 1 } }] }).sheet;
  assert.equal(undone.bars.maxHp, 10);
  assert.equal(undone.bars.hp, 10);
});

const withDie = await load({ ...template("simples"), id: "sis-dado", name: "Dado", levelUp: { points: 0, die: 8 },
  resources: [{ key: "hp", label: "Vida", color: "bar-red", max: "10", levelGain: "1d6" }] });
const lockBar = (key, label, lock) => ({ key, label, color: "bar-blue", max: "10", regen: "2", lock: { on: true, onZero: "", regenWhileLocked: true, restUnlocks: true, unlock: { type: "valor", amount: "MAX / 2" }, ...lock } });
const locks = await load({
  ...template("simples"), id: "sis-trava", name: "Trava", levelUp: { points: 0 },
  resources: [
    ...template("simples").resources,
    lockBar("a", "A", { onZero: "MAX / 2", unlock: { type: "rodadas", amount: "3" } }),
    lockBar("b", "B", { unlock: { type: "nivel", amount: "3" } }),
    lockBar("c", "C", { restUnlocks: false, unlock: { type: "manual", amount: "1" } }),
    lockBar("d", "D", { regenWhileLocked: false }),
    { ...lockBar("e", "E", { unlock: { type: "rodadas", amount: "1" } }), regen: "" },
    lockBar("f", "F", { unlock: { type: "rodadas", amount: "1" } }),
    lockBar("t", "T", { unlock: { type: "turnos", amount: "2" } }),
    lockBar("r", "R", { onZero: "MAX / 3", round: { onZero: "cima", amount: "baixo" } }),
  ],
});
const lockBase = locks.buildUpdatedSheet({ id: "a", level: 1, stats: {} });

test("trava por rodadas: vai para metade e fica 3 rodadas sem poder gastar", () => {
  let s = locks.syncOverheatFlags({ ...lockBase, bars: { ...lockBase.bars, a: 0 } });
  assert.equal(s.bars.a, 5);
  assert.equal(locks.canSpendResource(s, "a"), false);
  for (let i = 0; i < 2; i++) s = locks.tickLocks(s, "round").sheet;
  assert.equal(locks.canSpendResource(s, "a"), false);
  assert.deepEqual(locks.tickLocks(s, "round").log, ["A destravou."]);
});

test("trava por nível, manual com descanso desligado, e sem regenerar", () => {
  const zeroed = locks.syncOverheatFlags({ ...lockBase, bars: { ...lockBase.bars, b: 0, c: 0, d: 0 } });
  assert.equal(locks.canSpendResource(locks.applyLevelUpHp(zeroed, 1, 2, { rolls: [] }).sheet, "b"), false);
  assert.equal(locks.canSpendResource(locks.applyLevelUpHp(zeroed, 1, 3, { rolls: [] }).sheet, "b"), true);
  const rested = locks.applyLongRest(zeroed);
  assert.equal(locks.canSpendResource(rested, "c"), false);
  assert.equal(locks.canSpendResource(locks.unlockBar(rested, "c"), "c"), true);
  assert.equal(locks.applyTurnRegen(zeroed).bars.d, 0);
});

const nextLevel = await load({
  ...template("simples"), id: "sis-proximo", name: "Próximo", levelUp: { points: 0 },
  resources: [
    ...template("simples").resources,
    lockBar("g", "G", { unlock: { type: "nivel", amount: "NIVEL + 1" } }),
    lockBar("h", "H", { unlock: { type: "nivel", amount: "NIVEL" } }),
  ],
});

test("trava por nível com NIVEL + 1: o alvo é fixado ao travar e destrava no nível seguinte", () => {
  const base = nextLevel.buildUpdatedSheet({ id: "a", level: 1, stats: {} });
  const locked = nextLevel.syncOverheatFlags({ ...base, bars: { ...base.bars, g: 0 } });
  assert.equal(locked.lockInfo.g.level, 2);
  assert.equal(nextLevel.canSpendResource(locked, "g"), false);
  assert.equal(nextLevel.canSpendResource(nextLevel.syncOverheatFlags(locked), "g"), false);
  assert.equal(nextLevel.canSpendResource(nextLevel.applyLevelUpHp(locked, 1, 2, { rolls: [] }).sheet, "g"), true);
});

test("destravou ainda em 0: não trava de novo até a barra subir e zerar outra vez", () => {
  const at = (n, s) => ({ ...s, bars: { ...s.bars, e: n } });
  let s = locks.syncOverheatFlags(at(0, lockBase));
  assert.equal(locks.canSpendResource(s, "e"), false);
  s = locks.tickLocks(s, "round").sheet;
  assert.equal(locks.canSpendResource(s, "e"), true);
  s = locks.syncOverheatFlags(s);
  assert.equal(locks.canSpendResource(s, "e"), true);
  s = locks.syncOverheatFlags(at(3, s));
  assert.equal(locks.canSpendResource(locks.syncOverheatFlags(at(0, s)), "e"), false);
});

test("a regeneração tira a marca de destravada: zerar de novo trava", () => {
  const at = (n, s) => ({ ...s, bars: { ...s.bars, f: n } });
  let s = locks.tickLocks(locks.syncOverheatFlags(at(0, lockBase)), "round").sheet;
  assert.equal(locks.canSpendResource(s, "f"), true);
  assert.equal(s.bars.f, 0);
  s = locks.applyTurnRegen(s);
  assert.equal(s.bars.f, 2);
  assert.equal(locks.canSpendResource(locks.syncOverheatFlags(at(0, s)), "f"), false);
});

test("vida por nível por conta não deixa dados soltos no registro", () => {
  const s = withDie.buildUpdatedSheet({ id: "a", level: 1, bars: { hp: 10 }, stats: {} });
  const gains = withDie.rollLevelUpGains(s, 1, 2, () => 6);
  const { snapshot, rolls } = withDie.applyLevelUpHp(s, 1, 2, { gains });
  assert.deepEqual(rolls, []);
  assert.deepEqual(snapshot.rolls, []);
  assert.equal(snapshot.gain, 0);
});

const drain = await load({
  ...template("simples"), id: "sis-dreno", name: "Dreno", levelUp: { points: 0 },
  resources: [
    { key: "hp", label: "Vida", color: "bar-red", max: "10" },
    lockBar("mana", "Mana", {}),
  ],
  rolls: [{ key: "dreno", label: "Dreno", formula: "2d6", round: "baixo", targets: [{ bar: "hp", op: "somar" }, { bar: "mana", op: "subtrair" }] }],
});
const drainBase = drain.buildUpdatedSheet({ id: "a", level: 1, stats: {} });

test("rolagem soma e subtrai em barras, com limites e trava", () => {
  const out = drain.applyRollToBars({ ...drainBase, bars: { ...drainBase.bars, hp: 8, mana: 3 } }, "dreno", 5);
  assert.deepEqual([out.sheet.bars.hp, out.sheet.bars.mana], [10, 0]);
  assert.deepEqual(out.changes, [{ key: "hp", from: 8, to: 10 }, { key: "mana", from: 3, to: 0 }]);
  assert.equal(drain.canSpendResource(out.sheet, "mana"), false);
  const locked = drain.syncOverheatFlags({ ...drainBase, bars: { ...drainBase.bars, hp: 8, mana: 0 } });
  assert.equal(drain.applyRollToBars(locked, "dreno", 5).error, "Mana está travada.");
  assert.equal(locked.bars.hp, 8);
});

test("rollSheetRoll rola a conta da rolagem", () => {
  const out = drain.rollSheetRoll(drainBase, "dreno", () => 3);
  assert.equal(out.total, 6);
  assert.equal(out.dice.length, 2);
  assert.equal(drain.rollSheetRoll(drainBase, "nada").total, 0);
});

test("efeito que zera a barra na rodada: a trava não perde rodada no mesmo momento", () => {
  const effect = { id: 1, name: "Dreno", drainType: "f", drainAmount: 10, tickMode: "round", rounds: 1 };
  let s = locks.tickSheet({ ...lockBase, effects: [effect] }, ["round"], false).sheet;
  assert.equal(s.bars.f, 0);
  assert.equal(locks.canSpendResource(s, "f"), false);
  assert.equal(locks.lockStatus(s, locks.getResource("f")), "travada · 1 rodada");
  const next = locks.tickSheet(s, ["round"], false);
  assert.equal(locks.canSpendResource(next.sheet, "f"), true);
  assert.deepEqual(next.logs, ["F destravou."]);
});

test("trava por turnos: conta só no início do turno do personagem", () => {
  const t = locks.getResource("t");
  let s = locks.syncOverheatFlags({ ...lockBase, bars: { ...lockBase.bars, t: 0 } });
  assert.equal(locks.lockStatus(s, t), "travada · 2 turnos");
  s = locks.tickLocks(s, "round").sheet;
  s = locks.tickLocks(s, "turnEnd").sheet;
  assert.equal(locks.lockStatus(s, t), "travada · 2 turnos");
  s = locks.tickLocks(s, "turnStart").sheet;
  assert.equal(locks.lockStatus(s, t), "travada · 1 turno");
  s = locks.tickLocks(s, "turnStart").sheet;
  assert.equal(locks.lockStatus(s, t), "");
});

test("o mestre destrava pela lista de barras travadas, e a gravação leva só a trava", () => {
  const s = locks.syncOverheatFlags({ ...lockBase, bars: { ...lockBase.bars, c: 0, e: 0 } });
  assert.deepEqual(locks.lockedBars(s).map((x) => [x.res.key, x.status]), [["c", "travada · até o mestre destravar"], ["e", "travada · 1 rodada"]]);
  const unlocked = locks.unlockBar(s, "c");
  assert.deepEqual(locks.lockedBars(unlocked).map((x) => x.res.key), ["e"]);
  const patch = diffSheet(s, unlocked);
  assert.deepEqual(patch, { "overheat.c": false, "lockInfo.c": { released: true } });
});

test("arredondamento das contas da trava: o escolhido, e para baixo nos dados antigos", () => {
  const s = locks.syncOverheatFlags({ ...lockBase, bars: { ...lockBase.bars, r: 0, a: 0 } });
  assert.equal(s.bars.r, 4);
  assert.equal(s.bars.a, 5);
  const old = fillSystem({ name: "X", resources: [{ key: "hp", label: "Vida", max: "10" }, { key: "m", label: "M", max: "10", lock: { on: true } }] });
  assert.deepEqual(old.resources[1].lock.round, { onZero: "baixo", amount: "baixo" });
});

test("trava por nível com alvo que o personagem já tem destrava no próximo nível", () => {
  const base = nextLevel.buildUpdatedSheet({ id: "a", level: 3, stats: {} });
  const locked = nextLevel.syncOverheatFlags({ ...base, bars: { ...base.bars, h: 0 } });
  assert.equal(locked.lockInfo.h.level, 4);
  assert.equal(nextLevel.canSpendResource(nextLevel.applyLevelUpHp(locked, 3, 4, { rolls: [] }).sheet, "h"), true);
});

const bonusLock = await load({
  ...template("simples"), id: "sis-bonus-trava", name: "Bônus e trava", levelUp: { points: 0 },
  infoFields: [{ key: "race", label: "Raça" }],
  choiceRules: [{ key: "y", field: "race", value: "yotun", bonuses: [{ target: "atributo", key: "cor", formula: "2" }, { target: "teste", key: "cor", formula: "10" }] }],
  resources: [...template("simples").resources, lockBar("m", "M", { onZero: "COR", unlock: { type: "rodadas", amount: "COR" } })].map((r) => (r.key === "m" ? { ...r, max: "20" } : r)),
});

test("contas da trava usam os atributos do máximo: base + bônus de atributo, sem modos nem teste", () => {
  const s = bonusLock.buildUpdatedSheet({ id: "a", level: 1, stats: { cor: 1 }, characterInfo: { race: "Yotun" }, modes: [{ active: true, modifiers: { cor: 5 } }] });
  const locked = bonusLock.syncOverheatFlags({ ...s, bars: { ...s.bars, m: 0 } });
  assert.equal(locked.bars.m, 3);
  assert.equal(locked.lockInfo.m.roundsLeft, 3);
});

test("bônus nos máximos e calculados enxergam os modos, como no resto da ficha; sistema antigo não muda", () => {
  const pack = buildPack({
    ...template("simples"),
    infoFields: [{ key: "race", label: "Raça" }],
    choiceRules: [{ key: "y", field: "race", value: "yotun", bonuses: [{ target: "atributo", key: "agi", formula: "COR" }, { target: "calculado", key: "defesa", formula: "COR" }] }],
    resources: [{ key: "hp", label: "Vida", max: "AGI" }],
  });
  const sheet = { level: 1, stats: { cor: 2, agi: 0, men: 0 }, characterInfo: { race: "Yotun" }, modes: [{ active: true, modifiers: { cor: 3 } }] };
  assert.equal(pack.sheet.resources[0].defaultMax(sheet), 5);
  assert.equal(pack.sheet.derived[0].compute(sheet, () => 0), 15);
  const old = buildPack(oldD20());
  const plain = { level: 2, stats: { con: 14, des: 12 } };
  const moded = { ...plain, modes: [{ active: true, modifiers: { con: 4, des: 4 } }] };
  assert.equal(old.sheet.resources[0].defaultMax(moded), old.sheet.resources[0].defaultMax(plain));
  assert.equal(old.sheet.derived[0].compute(moded, (k) => plain.stats[k] ?? 10), old.sheet.derived[0].compute(plain, (k) => plain.stats[k] ?? 10));
});

test("validação nomeia a regra pela posição quando a escolha foi apagada", () => {
  const errs = validateSystem({ name: "X", levelUp: { points: 0 },
    choiceRules: [{ field: "", value: "x", bonuses: [{ target: "atributo", key: "", formula: "1" }] }],
    rolls: [{ label: "", formula: "1d6", targets: [{ bar: "", op: "somar" }] }] }).map((e) => e.text);
  assert.ok(errs.includes("Bônus por escolha 1: escolha o campo."));
  assert.ok(errs.includes("Bônus por escolha 1: escolha o atributo."));
  assert.ok(errs.includes("Rolagem 1: escolha a barra."));
  assert.ok(errs.every((t) => !t.includes('""')));
});

test("importar limita as listas dentro dos itens", () => {
  const data = fillSystem({
    name: "X",
    choiceRules: [{ key: "r", field: "race", value: "x", bonuses: Array.from({ length: 30 }, () => ({ target: "atributo", key: "a", formula: "1" })) }],
    rolls: [{ key: "r", label: "R", formula: "1d6", targets: Array.from({ length: 15 }, () => ({ bar: "hp", op: "somar" })) }],
    infoFields: [{ key: "race", label: "Raça", type: "lista", options: Array.from({ length: 150 }, (_, i) => `O${i}`) }],
  });
  assert.equal(data.choiceRules[0].bonuses.length, 20);
  assert.equal(data.rolls[0].targets.length, 10);
  assert.equal(data.infoFields[0].options.length, 100);
});

test("sistema antigo com dado de vida segue como hoje", async () => {
  const old = await load({ ...oldD20(), id: "sis-velho", name: "Velho" });
  const s = old.buildUpdatedSheet({ id: "a", level: 1, bars: { hp: 8, maxHp: 8 }, stats: {} });
  const { sheet } = old.applyLevelUpHp(s, 1, 2, { rolls: [{ kind: "level", value: 5 }] });
  assert.equal(sheet.bars.maxHp, 13);
});
