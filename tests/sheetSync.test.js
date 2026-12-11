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
  // Apagar a chave grava o mapa inteiro; um patch pontilhado deixaria a trava antiga no banco.
  const unlocked = { ...locked, overheat: { a: false, b: true }, lockInfo: { b: { roundsLeft: 3 } } };
  assert.deepEqual(diffSheet(locked, unlocked), {
    "overheat.a": false,
    lockInfo: { b: { roundsLeft: 3 } },
  });
});

test("trava que o jogador também mudou não é apagada pelo destrave do mestre", () => {
  const locked = { ...base, lockInfo: { a: { roundsLeft: 3 } } };
  const local = { ...locked, lockInfo: { a: { roundsLeft: 2 } } };
  const remote = { ...locked, lockInfo: {} };
  assert.deepEqual(mergeSheet(locked, local, remote).lockInfo, { a: { roundsLeft: 2 } });
});

test("snapshot incompleto não apaga campo do Cataclysm; só a trava some", () => {
  const full = {
    ...base,
    notes: "",
    bars: { hp: 100, inata: 50 },
    stats: { fis: 1, des: 2, legado: 7 },
    skills: { Atletismo: 2, Furtividade: 1 },
    coins: { gp: 3, sp: 1 },
    characterInfo: { class: "Guerreiro", age: "30" },
    overheat: { inata: true, ether: false },
    lockInfo: { inata: { roundsLeft: 2 }, ether: { roundsLeft: 1 } },
  };
  const local = {
    ...full,
    notes: "digitando",
    bars: { hp: 90, inata: 50 },
    stats: { fis: 1, des: 4, legado: 7 },
    skills: { Atletismo: 2, Furtividade: 3 },
  };
  const remote = {
    ...full,
    bars: { hp: 80 },
    stats: { fis: 1 },
    skills: { Atletismo: 2 },
    coins: { gp: 3 },
    characterInfo: { class: "Guerreiro" },
    overheat: { ether: false },
    lockInfo: { ether: { roundsLeft: 1 } },
  };
  const merged = mergeSheet(full, local, remote);
  assert.deepEqual(merged.lockInfo, { ether: { roundsLeft: 1 } });
  assert.equal(merged.overheat.inata, true);
  assert.equal(merged.bars.inata, 50);
  assert.equal(merged.bars.hp, 70);
  assert.equal(merged.stats.legado, 7);
  assert.equal(merged.stats.des, 4);
  assert.equal(merged.skills.Furtividade, 3);
  assert.equal(merged.coins.sp, 1);
  assert.equal(merged.characterInfo.age, "30");
  assert.equal(merged.notes, "digitando");
});
