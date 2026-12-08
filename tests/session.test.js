import test from "node:test";
import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { readFileSync } from "node:fs";

// O serviço importa o Firebase; aqui só interessam as funções puras de validade.
const source = readFileSync(new URL("../src/services/sessionService.js", import.meta.url), "utf8")
  .replace(/import \{[\s\S]*?\} from "firebase\/firestore";/, "")
  .replace(/import \{ db \}[^\n]*\n/, "const db = null;\n");
const { SESSION_IDLE_MS, isSessionExpired, onlineNames } = await import(
  "data:text/javascript;base64," + Buffer.from(source).toString("base64")
);

const now = 1_800_000_000_000;

test("sessão se encerra só depois de 6 horas sem ninguém", () => {
  assert.equal(SESSION_IDLE_MS, 6 * 3600 * 1000);
  const old = now - 48 * 3600 * 1000;
  assert.equal(isSessionExpired({ createdAt: old, lastActiveAt: now - 5.9 * 3600 * 1000 }, now), false);
  assert.equal(isSessionExpired({ createdAt: old, lastActiveAt: now - 6 * 3600 * 1000 }, now), true);
  assert.equal(isSessionExpired({ createdAt: now - 3600 * 1000 }, now), false);
});

test("lista só quem deu sinal há pouco", () => {
  const presence = { a: { name: "Ana", at: now - 60_000 }, b: { name: "Beto", at: 0 }, c: { name: "Caio", at: now - 3600_000 } };
  assert.deepEqual(onlineNames({ presence }, now), ["Ana"]);
});
