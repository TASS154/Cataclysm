import test from "node:test";
import assert from "node:assert/strict";
import { compileFormula, formulaNames } from "../src/systems/formula.js";

const seq = (...vals) => { let i = 0; return () => vals[i++ % vals.length]; };
const roll = (text, values = {}, roller = () => 1, extra = {}) =>
  compileFormula(text, Object.keys(values), extra, { dice: true }).roll(values, roller);

test("dados: NdM, nome antes do d, função antes do d e conta entre parênteses", () => {
  assert.equal(roll("3d8 + 2", {}, seq(8)).total, 26);
  assert.equal(roll("FORd8", { for: 3 }, seq(2)).total, 6);
  assert.equal(roll("FORd8", { for: 3 }).dice.length, 3);
  assert.equal(roll("mod(FOR)d6", { for: 14 }, seq(6), { mod: (v) => Math.floor((v - 10) / 2) }).total, 12);
  assert.equal(roll("(NIVEL+1)d4", { nivel: 2 }, seq(4)).total, 12);
  assert.equal(roll("d20", {}, seq(17)).total, 17);
});

test("dados: contagem abaixo de 1 não rola nada e acima de 100 para em 100", () => {
  assert.deepEqual(roll("FORd8", { for: 0 }).dice, []);
  assert.equal(roll("FORd8", { for: -2 }).total, 0);
  const big = roll("FORd6", { for: 500 });
  assert.equal(big.dice.length, 100);
  assert.equal(big.capped, true);
});

test("campo de valor recusa dado", () => {
  assert.equal(compileFormula("2d6", []).error, "Este campo não rola dados. Use uma rolagem.");
  assert.ok(compileFormula("2d1", [], {}, { dice: true }).error);
  assert.ok(compileFormula("2d1001", [], {}, { dice: true }).error);
});

test("arredondamento por campo", () => {
  const r = (round) => compileFormula("7 / 2", [], {}, { round }).run({});
  assert.equal(r(undefined), 3);
  assert.equal(r("baixo"), 3);
  assert.equal(r("cima"), 4);
  assert.equal(r("proximo"), 4);
  assert.equal(compileFormula("-7 / 2", [], {}, { round: "cima" }).run({}), -3);
});

test("formulaNames lista nomes sem funções", () => {
  assert.deepEqual(formulaNames("mod(FOR) + BÔNUS * NIVEL + FORd8").sort(), ["bonus", "for", "nivel"]);
});
