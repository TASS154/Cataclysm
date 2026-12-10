import test from "node:test";
import assert from "node:assert/strict";
import { fillSystem } from "../src/systems/custom.js";
import { createEngine } from "../src/systems/engine.js";

const data = fillSystem({
  name: "X", levelUp: { points: 0 },
  attributes: [{ key: "for", label: "FOR" }, { key: "res", label: "RES" }],
  formulas: [{ key: "by", label: "BONUS_YOTUN", formula: "NIVEL * 5" }],
  infoFields: [{ key: "race", label: "Raça", type: "lista", options: ["Yotun"] }],
  choiceRules: [{ key: "y", field: "race", value: "Yotun", bonuses: [
    { target: "atributo", key: "for", formula: "BONUS_YOTUN" },
    { target: "atributo", key: "res", formula: "FOR / 2" },
    { target: "teste", key: "for", formula: "2" },
  ] }],
});
const engine = createEngine(data);
const sheet = (level, race) => ({ level, stats: { for: 10, res: 0 }, characterInfo: { race } });

test("regra casa sem maiúsculas, acentos e espaços", () => {
  for (const race of ["Yotun", "yotun", "  YÓTUN "]) assert.equal(engine.bonuses(sheet(1, race), { for: 10, res: 0 }).length, 3, race);
  assert.equal(engine.bonuses(sheet(1, "Yotunn"), { for: 10, res: 0 }).length, 0);
  assert.equal(engine.bonuses(sheet(1, undefined), { for: 10, res: 0 }).length, 0);
});

test("contas de bônus usam atributos sem bônus e acompanham o nível", () => {
  const b = engine.bonuses(sheet(2, "Yotun"), { for: 10, res: 0 });
  assert.deepEqual(engine.sumBonuses(b, "atributo"), { for: 10, res: 5 });
  assert.deepEqual(engine.sumBonuses(b, "teste"), { for: 2 });
  assert.equal(b[0].source, "Raça: Yotun");
});

test("FOR - BONUS_YOTUN tira exatamente o bônus", () => {
  const s = sheet(3, "Yotun");
  const stats = { for: 10 + 15, res: 5 };
  assert.equal(engine.evaluate("FOR - BONUS_YOTUN", s, stats), 10);
});

test("aviso lista o que subiu", () => {
  const before = engine.bonuses(sheet(1, "Yotun"), { for: 10, res: 0 });
  const after = engine.bonuses(sheet(2, "Yotun"), { for: 10, res: 0 });
  assert.deepEqual(engine.bonusNotices(before, after), ["Subiu: FOR +5 → +10 (Raça: Yotun)"]);
});

test("fórmulas em ciclo valem 0; extra e dados funcionam", () => {
  const loop = createEngine(fillSystem({
    attributes: [{ key: "for", label: "FOR" }],
    formulas: [{ key: "a", label: "A", formula: "B + 1" }, { key: "b", label: "B", formula: "A + 1" }],
  }));
  assert.equal(loop.values({ level: 1 }, { for: 3 }).a, 0);
  assert.equal(engine.evaluate("MAX / 2", sheet(1), { for: 10, res: 0 }, { extra: { max: 20 } }), 10);
  const r = engine.roll("2d6 + FOR", sheet(1), { for: 10, res: 0 }, {});
  assert.equal(r.dice.length, 2);
  assert.ok(r.total >= 12 && r.total <= 22);
});
