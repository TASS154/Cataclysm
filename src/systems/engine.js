/**
 * Motor de regras de um sistema criado na tela: valores da ficha (nível, atributos e fórmulas salvas),
 * bônus por escolha e contas avulsas. Nada aqui executa texto como código: tudo passa por `compileFormula`.
 */
import { formulaNames, plain } from "./formula.js";
import { formulaScope } from "./custom.js";

const sign = (n) => (n < 0 ? `${n}` : `+${n}`);

/** @param {object} data sistema já passado por `fillSystem` */
export function createEngine(data) {
  const scope = formulaScope(data);
  const saved = new Map((data.formulas || []).map((f) => [plain(f.label), f]));
  const initial = Object.fromEntries(data.attributes.map((a) => [a.key, Number(a.initial) || 0]));

  const cache = new Map();
  /** Cada conta é compilada uma vez por motor (roda a cada desenho da ficha). */
  const compile = (formula, round) => {
    const id = `${round}|${formula}`;
    if (!cache.has(id)) cache.set(id, scope.compile(formula, { round }));
    return cache.get(id);
  };

  /** Nível, atributos por sigla e fórmulas salvas, calculadas em ordem. Conta com ciclo ou erro vale 0. */
  function values(sheet, stats) {
    const out = { nivel: Math.max(1, Number(sheet?.level) || 1) };
    data.attributes.forEach((a) => {
      out[plain(a.label)] = Number(stats?.[a.key] ?? initial[a.key]) || 0;
    });
    const state = new Map();
    const bad = new Set();
    const resolve = (name) => {
      state.set(name, "busy");
      const f = saved.get(name);
      out[name] = 0;
      for (const dep of formulaNames(f.formula)) {
        if (!saved.has(dep)) continue;
        if (!state.has(dep)) resolve(dep);
        if (state.get(dep) === "busy" || bad.has(dep)) bad.add(name);
      }
      const compiled = compile(f.formula, f.round);
      if (!bad.has(name) && compiled.run) out[name] = compiled.run(out);
      state.set(name, "done");
    };
    saved.forEach((_, name) => state.has(name) || resolve(name));
    return out;
  }

  const labelOf = (target, key) => {
    const list = { atributo: data.attributes, teste: data.attributes, pericia: data.skills, barraMax: data.resources, calculado: data.derived }[target];
    const label = (list?.find((x) => x.key === key)?.label ?? key).trim();
    return target === "teste" ? `${label} (teste)` : label;
  };

  /** Bônus das regras cuja escolha está na ficha. As contas usam `baseStats`, sem os bônus. */
  function bonuses(sheet, baseStats) {
    const info = sheet?.characterInfo || {};
    const base = values(sheet, baseStats);
    const found = [];
    for (const rule of data.choiceRules || []) {
      const field = data.infoFields.find((f) => f.key === rule.field);
      const chosen = plain(info[rule.field]);
      if (!field || !chosen || chosen !== plain(rule.value)) continue;
      const source = `${field.label.trim()}: ${String(info[rule.field]).trim()}`;
      for (const b of rule.bonuses) {
        const run = compile(b.formula, b.round).run;
        found.push({ target: b.target, key: b.key, value: run ? run(base) : 0, source, ruleKey: rule.key });
      }
    }
    return found;
  }

  const sumBonuses = (list, target) => {
    const sums = {};
    for (const b of list) if (b.target === target) sums[b.key] = (sums[b.key] || 0) + b.value;
    return sums;
  };

  /** Uma linha por bônus que subiu ou apareceu. */
  function bonusNotices(before, after) {
    const id = (b) => `${b.ruleKey}|${b.target}|${b.key}`;
    const total = (list) => {
      const m = new Map();
      list.forEach((b) => m.set(id(b), (m.get(id(b)) || 0) + b.value));
      return m;
    };
    const was = total(before);
    const seen = new Set();
    const lines = [];
    for (const b of after) {
      if (seen.has(id(b))) continue;
      seen.add(id(b));
      const [then, now] = [was.get(id(b)) ?? 0, total(after).get(id(b))];
      if (now > then) lines.push(`Subiu: ${labelOf(b.target, b.key)} ${sign(then)} → ${sign(now)} (${b.source})`);
    }
    return lines;
  }

  const withExtra = (sheet, stats, extra = {}) => ({
    all: { ...values(sheet, stats), ...Object.fromEntries(Object.entries(extra).map(([k, v]) => [plain(k), Number(v) || 0])) },
    extraNames: Object.keys(extra),
  });

  /** Conta avulsa, como o máximo de uma barra. Conta inválida vale 0. */
  function evaluate(text, sheet, stats, { round, extra } = {}) {
    const { all, extraNames } = withExtra(sheet, stats, extra);
    return scope.compile(text, { round, extraNames }).run?.(all) ?? 0;
  }

  /** Rolagem com dados: `{ total, dice, capped }`. Conta inválida vale 0, sem dados. */
  function roll(text, sheet, stats, { round, extra, roller } = {}) {
    const { all, extraNames } = withExtra(sheet, stats, extra);
    const compiled = scope.compile(text, { round, dice: true, extraNames });
    return compiled.roll ? compiled.roll(all, roller) :{ total: 0, dice: [], capped: false };
  }

  return { values, bonuses, sumBonuses, bonusNotices, evaluate, roll };
}
