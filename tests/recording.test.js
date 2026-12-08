import test from "node:test";
import assert from "node:assert/strict";
import { Mixer, listChunks } from "../src/recording/timeline.js";

const voice = (seconds, level, rate) => new Float32Array(seconds * rate).fill(level);

async function mix(rate, pieces) {
  const out = [];
  const mixer = new Mixer(rate, async (samples) => out.push(...samples));
  for (const [at, samples] of pieces) await mixer.add(at, samples);
  await mixer.flush();
  return out.map((v) => Math.round(Math.atanh(v / 32767) * 10) / 10);
}

test("trechos de todas as faixas saem em ordem de início", () => {
  const chunks = listChunks([
    { id: "a", name: "Ana", starts: [100, 60100] },
    { id: "b", name: "Beto", starts: [900] },
    { id: "c", name: "Caio" },
  ]);
  assert.deepEqual(chunks.map((c) => c.trackId), ["a", "b", "a"]);
});

test("vozes simultâneas são somadas no tempo certo", async () => {
  const out = await mix(10, [
    [1000, voice(2, 0.2, 10)],
    [2000, voice(2, 0.3, 10)],
  ]);
  assert.equal(out.length, 30);
  assert.deepEqual([out[5], out[15], out[25]], [0.2, 0.5, 0.3]);
});

test("intervalo longo sem ninguém gravando é encurtado, e as vozes seguintes continuam alinhadas", async () => {
  const hour = 3600 * 1000;
  const out = await mix(10, [
    [0, voice(1, 0.2, 10)],
    [hour, voice(1, 0.3, 10)],
    [hour + 500, voice(1, 0.4, 10)],
  ]);
  assert.equal(out.length, 10 + 40 + 15);
  assert.deepEqual([out[20], out[52], out[57], out[62]], [0, 0.3, 0.7, 0.4]);
});
