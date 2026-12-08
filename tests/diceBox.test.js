import test from "node:test";
import assert from "node:assert/strict";
import { getSolid, readTop } from "../src/dice/solids.js";
import { throwDice } from "../src/dice/physics.js";

const SIDES = [4, 6, 8, 10, 12, 20];

test("cada sólido tem o número certo de faces e valores", () => {
  for (const sides of SIDES) {
    const solid = getSolid(sides);
    assert.equal(solid.faces.length, sides);
    assert.deepEqual([...solid.values].sort((a, b) => a - b), Array.from({ length: sides }, (_, i) => i + 1));
  }
});

test("a face virada para cima é a lida", () => {
  for (const sides of SIDES.filter((s) => s !== 4)) {
    const solid = getSolid(sides);
    solid.faces.forEach((face, i) => assert.equal(readTop(solid, face.normal).index, i));
  }
});

test("os dados param dentro da mesa com valores válidos", () => {
  const table = { halfW: 9, halfH: 6 };
  const { frames, values } = throwDice(SIDES, table);
  values.forEach((v, i) => assert.ok(v >= 1 && v <= SIDES[i]));
  const last = frames.at(-1);
  SIDES.forEach((_, i) => {
    assert.ok(Math.abs(last[i * 7]) < table.halfW && Math.abs(last[i * 7 + 2]) < table.halfH);
    assert.ok(last[i * 7 + 1] > 0);
  });
});
