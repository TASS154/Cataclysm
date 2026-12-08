import { test } from "node:test";
import assert from "node:assert/strict";
import { rollFormula, parseFormula, attributeResolver, rollDie } from "../src/utils/dice.js";

const sequence = (...values) => () => values.shift();

test("soma dados, números e atributos", () => {
  const resolve = attributeResolver({ fis: 4 }, { fis: "FIS" });
  const r = rollFormula("2d6 + 3 - FIS", resolve, sequence(5, 2));
  assert.equal(r.total, 5 + 2 + 3 - 4);
  assert.equal(r.modifier, -1);
  assert.equal(r.natural, null);
});

test("d20 sozinho informa o valor natural", () => {
  assert.equal(rollFormula("d20+5", undefined, sequence(20)).natural, 20);
  assert.equal(rollFormula("1d6", undefined, sequence(1)).natural, null);
});

test("vantagem e desvantagem descartam o dado certo", () => {
  const hi = rollFormula("2d20kh1", undefined, sequence(1, 17));
  assert.equal(hi.total, 17);
  assert.equal(hi.natural, 17);
  assert.deepEqual(hi.dice.map((d) => d.dropped), [true, false]);
  assert.equal(rollFormula("2d20kl1", undefined, sequence(20, 4)).natural, 4);
  assert.equal(rollFormula("2d20kh1", undefined, sequence(9, 9)).total, 9);
});

test("recusa fórmulas inválidas", () => {
  for (const bad of ["", "abc", "2d", "0d6", "101d6", "1d1", "2d6++3", "60d6+60d6", "2d6x"]) {
    assert.ok(parseFormula(bad).error, bad);
  }
});

test("rollDie fica no intervalo", () => {
  const seen = new Set(Array.from({ length: 2000 }, () => rollDie(6)));
  assert.deepEqual([...seen].sort(), [1, 2, 3, 4, 5, 6]);
});
