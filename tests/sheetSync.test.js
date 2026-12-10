import { test } from "node:test";
import assert from "node:assert/strict";
import { diffSheet, mergeSheet, sameValue } from "../src/utils/sheetSync.js";

const base = { name: "Ana", notes: "", bars: { hp: 100, inata: 50 }, stats: { fis: 1, des: 2 }, effects: [] };

test("diff envia só o que mudou", () => {
  assert.deepEqual(diffSheet(base, { ...base, bars: { hp: 90, inata: 50 } }), { "bars.hp": 90 });
  assert.deepEqual(diffSheet(base, { ...base, id: "x" }), {});
  assert.deepEqual(diffSheet(base, { ...base, stats: { fis: 2, des: 2 } }), { stats: { fis: 2, des: 2 } });
  assert.deepEqual(diffSheet(base, { ...base, bars: { hp: 100 } }), { bars: { hp: 100 } });
});

test("ordem das chaves não conta como mudança", () => {
  assert.ok(sameValue({ a: 1, b: [{ c: 1, d: 2 }] }, { b: [{ d: 2, c: 1 }], a: 1 }));
});

test("dano do mestre aparece sem perder o texto que o jogador digita", () => {
  const local = { ...base, notes: "digitando" };
  const remote = { ...base, bars: { hp: 70, inata: 50 } };
  const merged = mergeSheet(base, local, remote);
  assert.equal(merged.notes, "digitando");
  assert.equal(merged.bars.hp, 70);
});

test("mudanças dos dois lados no mesmo número se somam", () => {
  const local = { ...base, bars: { hp: 95, inata: 50 } };
  const remote = { ...base, bars: { hp: 80, inata: 50 } };
  assert.equal(mergeSheet(base, local, remote).bars.hp, 75);
  assert.equal(mergeSheet(base, { ...base, bars: { hp: 5, inata: 50 } }, remote).bars.hp, 0);
});

test("efeito novo do mestre entra na ficha", () => {
  const remote = { ...base, effects: [{ id: 1, name: "Veneno" }] };
  assert.equal(mergeSheet(base, base, remote).effects.length, 1);
});

test("travas se juntam por barra: o mestre destrava uma e o jogador mexe em outra", () => {
  const locked = { ...base, overheat: { a: true, b: true }, lockInfo: { a: { roundsLeft: 2 }, b: { roundsLeft: 3 } } };
  const remote = { ...locked, overheat: { a: false, b: true }, lockInfo: { b: { roundsLeft: 3 } } };
  const local = { ...locked, lockInfo: { a: { roundsLeft: 2 }, b: { roundsLeft: 2 } } };
  const merged = mergeSheet(locked, local, remote);
  assert.deepEqual(merged.lockInfo, { b: { roundsLeft: 2 } });
  assert.equal(merged.overheat.a, false);
  assert.deepEqual(diffSheet(locked, local), { "lockInfo.b": { roundsLeft: 2 } });
});
