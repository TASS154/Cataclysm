import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { jsonReport, systemGraph, systemJson } from "../src/systems/advanced.js";
import { ITEMS, TEMPLATES, fillSystem } from "../src/systems/custom.js";

const d20 = () => fillSystem({ ...TEMPLATES.find((t) => t.id === "d20").data, name: "Teste" });

test("o JSON do próprio sistema volta igual, sem avisos", () => {
  for (const template of TEMPLATES) {
    const system = fillSystem({ ...template.data, name: "X" });
    const report = jsonReport(systemJson(system), system);
    assert.deepEqual([report.ignored, report.errors, report.lost], [[], [], []], template.id);
    assert.deepEqual(report.data, system);
  }
});

test("campo inventado, valor fora da lista e referência errada aparecem", () => {
  const raw = JSON.parse(systemJson(d20())).system;
  raw.resources[1].maximo = "10";
  raw.rolls = [{ label: "Cura", formula: "1d8", targets: [{ bar: "vida", op: "curar" }] }];
  raw.skills[0].attribute = "forca";
  const report = jsonReport(JSON.stringify(raw), d20());
  assert.ok(report.ignored.some((t) => t.startsWith("resources[1].maximo")));
  assert.ok(report.ignored.some((t) => t.startsWith("rolls[0].targets[0].op")));
  assert.ok(report.errors.some((e) => e.text.includes('"vida"')));
  assert.ok(report.errors.some((e) => e.text.includes('"forca"')));
});

test("erro de escrita diz a linha; cerca de código é aceita; barra que some é avisada", () => {
  assert.match(jsonReport('{\n "name": "a",\n}', d20()).error, /linha 3/);
  assert.ok(jsonReport("[1]", d20()).error);
  const raw = JSON.parse(systemJson(d20())).system;
  raw.resources.pop();
  delete raw.skills;
  const report = jsonReport("```json\n" + JSON.stringify(raw) + "\n```", d20());
  assert.deepEqual(report.ignored, []);
  assert.ok(report.lost.some((t) => t.includes('"Mana"')));
  assert.ok(report.lost.some((t) => t.startsWith('"skills" não veio')));
});

test("grafo liga atributo, fórmula salva, bônus e rolagem", () => {
  const system = fillSystem({
    ...d20(),
    formulas: [{ key: "bonusraca", label: "BONUS_RACA", formula: "NIVEL * 5" }],
    choiceRules: [{ key: "regra", field: "race", value: "Yotun", bonuses: [{ target: "atributo", key: "for", formula: "BONUS_RACA" }] }],
    rolls: [{ key: "cura", label: "Cura", formula: "FORd8", targets: [{ bar: "hp", op: "somar" }] }],
  });
  const { edges, nodes } = systemGraph(system);
  const has = (from, to, kind) => edges.some((e) => e.from === from && e.to === to && e.kind === kind);
  assert.ok(has("formulas:bonusraca", "choiceRules:regra", "usa"));
  assert.ok(has("choiceRules:regra", "attributes:for", "bonus"));
  assert.ok(has("attributes:for", "rolls:cura", "usa"));
  assert.ok(has("rolls:cura", "resources:hp", "soma"));
  assert.ok(has("attributes:con", "resources:hp", "usa"));
  assert.equal(new Set(nodes.map((n) => n.id)).size, nodes.length);
});

test("o manual cita todos os campos e os exemplos dele são aceitos sem avisos", () => {
  const manual = readFileSync(new URL("../docs/MANUAL-SISTEMAS.md", import.meta.url), "utf8");
  const names = new Set();
  const collect = (value) => {
    if (Array.isArray(value)) return value.forEach(collect);
    if (!value || typeof value !== "object") return;
    Object.entries(value).forEach(([key, v]) => {
      names.add(key);
      collect(v);
    });
  };
  collect(ITEMS);
  collect(fillSystem({}));
  const missing = [...names].filter((name) => !manual.includes(`\`${name}\``) && !manual.includes(`"${name}"`));
  assert.deepEqual(missing, []);

  const examples = [...manual.matchAll(/```json\r?\n([\s\S]*?)```/g)].map((m) => m[1]);
  assert.ok(examples.length >= 1);
  for (const example of examples) {
    const report = jsonReport(example, {});
    assert.equal(report.error, undefined, report.error);
    assert.deepEqual([report.ignored, report.errors], [[], []]);
  }
});
