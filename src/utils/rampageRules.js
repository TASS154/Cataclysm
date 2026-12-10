/** Núcleo mecânico — fórmulas e migração de ficha. Os dados vêm de system.sheet (pacote ativo). */
import { system } from "../systems";
import { MAX_DICE, attributeResolver, rollDie } from "./dice";

const SHEET = system.sheet;

export const CORE_STATS = SHEET.attributes.filter((a) => a.core).map((a) => a.key);
export const SPECIAL_STATS = SHEET.attributes.filter((a) => !a.core).map((a) => a.key);
export const ALL_STATS = SHEET.attributes.map((a) => a.key);
export const STAT_LABELS = Object.fromEntries(SHEET.attributes.map((a) => [a.key, a.label]));
export const EMPTY_STATS = Object.fromEntries(SHEET.attributes.map((a) => [a.key, Number(a.initial) || 0]));
export const RESOURCES = SHEET.resources;
export const LEVEL_UP = SHEET.levelUp;
export const ABILITY_TYPES = SHEET.abilityTypes;
export const SKILLS = SHEET.skills;
export const FOCUS = SHEET.focus;

/** Dado dos testes: 1d20, ou o que o sistema usar (2d6, 1d100…). */
export const TEST = (() => {
  const [, count, sides] = /^(\d*)d(\d+)$/i.exec(system.dice.test) || [null, "1", "20"];
  return { count: Number(count) || 1, sides: Number(sides), dice: `${Number(count) || 1}d${sides}`, under: !!system.dice.rollUnder };
})();

/** Dados de um teste. Vantagem rola um dado a mais e descarta o pior; desvantagem, o melhor. */
export function testDice(mode = "normal") {
  if (mode === "normal") return TEST.dice;
  const keepHigh = (mode === "advantage") !== TEST.under;
  return `${TEST.count + 1}d${TEST.sides}k${keepHigh ? "h" : "l"}${TEST.count}`;
}

/**
 * Bônus das regras por escolha (raça, classe…) numa ficha; vazio em pacote de código.
 * Recalcula base + modos aqui, sem importar o modelo da ficha (evita dependência circular).
 */
export function sheetBonuses(sheet) {
  if (!SHEET.bonuses || !sheet) return [];
  const base = sheet.stats || {};
  const mods = {};
  (sheet.modes || []).filter((m) => m.active).forEach((m) => {
    Object.entries(m.modifiers || {}).forEach(([k, v]) => {
      mods[k] = (mods[k] || 0) + Number(v);
    });
  });
  const keys = Object.keys({ ...EMPTY_STATS, ...base });
  return SHEET.bonuses(sheet, Object.fromEntries(keys.map((k) => [k, (Number(base[k]) || 0) + (Number(mods[k]) || 0)])));
}

const bonusSum = (sheet, target, key) => sheetBonuses(sheet).reduce((n, b) => (b.target === target && b.key === key ? n + b.value : n), 0);

/** Atributo e bônus de uma perícia numa ficha. Perícia que o sistema não tem (mais) não soma nada. */
export function skillCheck(key, sheet) {
  const skill = SKILLS.find((s) => s.key === key);
  const bonus = skill ? (Number(sheet?.skills?.[key]) || 0) + bonusSum(sheet, "pericia", key) : 0;
  return { attributeKey: skill?.attribute || "puro", bonus, title: skill?.label };
}
/** Exemplo para os campos de dado, com um atributo que existe no sistema. */
export const DICE_EXAMPLE = CORE_STATS.length ? `1d8+${STAT_LABELS[CORE_STATS[0]]}` : "1d8+2";

/** Tipo de uma habilidade. Um tipo que o sistema não tem (mais) conta como o primeiro. */
export const abilityType = (value) => ABILITY_TYPES.find((t) => t.value === value) || ABILITY_TYPES[0];

/** Quanto um atributo soma na rolagem: o próprio valor, ou a conta do sistema (ex.: (valor − 10) ÷ 2). */
export const rollModifier = (value) => (SHEET.rollValue ? SHEET.rollValue(Number(value) || 0) : Number(value) || 0);

/** Lê os atributos de uma ficha dentro de fórmulas de dado. */
export function statResolver(stats) {
  const find = attributeResolver(stats, STAT_LABELS);
  return (name) => {
    const value = find(name);
    return value === null ? null : rollModifier(value);
  };
}

const clone = (o) => (typeof structuredClone === "function" ? structuredClone(o) : JSON.parse(JSON.stringify(o)));

export function hasLegacyStats(stats = {}) {
  return SHEET.migrateLegacyStats(stats) !== null;
}

/**
 * Converte atributos de formatos antigos (definido pelo pacote) e preenche os que faltam com o valor inicial.
 * As chaves que este sistema não conhece são mantidas: podem ser de uma versão antiga ou de
 * outro sistema, e `stats` é gravado inteiro.
 */
export function migrateStats(stats = {}) {
  const known = SHEET.migrateLegacyStats(stats) || stats;
  return { ...stats, ...Object.fromEntries(ALL_STATS.map((k) => [k, known[k] == null ? EMPTY_STATS[k] : Number(known[k]) || 0])) };
}

export function floor(n) {
  return Math.floor(Number(n) || 0);
}

/** Recurso pelo nome, chave, apelido (ex.: "pe") ou chave de overheat. */
export function getResource(name) {
  return RESOURCES.find((r) => r.key === name || r.overheat === name || (r.aliases || []).includes(name)) || null;
}

/** Nome curto da barra, para custos e avisos. */
export const resourceName = (r) => r?.short || r?.overheatLabel || r?.label || "";

/** Máximo padrão (sem valor salvo na ficha). */
export function resourceDefaultMax(res, sheet, level = Number(sheet?.level) || 1) {
  if (res.fixedMax != null) return res.fixedMax;
  if (typeof res.defaultMax === "function") return Number(res.defaultMax(sheet)) || 0;
  if (res.perLevel) return level * res.perLevel;
  return 0;
}

/** Bônus das regras no máximo de uma barra (0 em pacote de código e em máximo fixo). */
export const resourceBonus = (res, sheet) => (res.fixedMax != null ? 0 : bonusSum(sheet, "barraMax", res.key));

export function resourceMax(res, sheet) {
  if (res.fixedMax != null) return res.fixedMax;
  return (Number(sheet?.bars?.[res.maxKey]) || resourceDefaultMax(res, sheet)) + resourceBonus(res, sheet);
}

/** { [chave do recurso]: máximo } */
export function getBarMaxes(sheet) {
  return Object.fromEntries(RESOURCES.map((r) => [r.key, resourceMax(r, sheet)]));
}

/** Descanso curto: +floor(atual/2) em cada barra com restOnRest, cap no máx. */
export function applyShortRestBars(sheet) {
  const s = clone(sheet);
  if (!s.bars) s.bars = {};
  const maxes = getBarMaxes(s);
  for (const r of RESOURCES.filter((x) => x.restOnRest)) {
    const cur = Number(s.bars[r.key]) || 0;
    s.bars[r.key] = Math.min(maxes[r.key], cur + floor(cur / 2));
  }
  return clearReleased(s);
}

const OVERHEAT_RESOURCES = RESOURCES.filter((r) => r.overheat);

const CODE_LOCK = { on: true, onZero: "", regenWhileLocked: true, restUnlocks: true, unlock: { type: "valor", amount: "MAX / 2" } };

/** Regras de trava de uma barra: as do sistema, ou as de sempre (metade do máximo) em pacote de código. null se não trava. */
export function lockConfig(res) {
  if (res?.lock?.on) return res.lock;
  return res?.overheat ? CODE_LOCK : null;
}

/**
 * Número de uma conta de trava (MAX = máximo da barra), com os mesmos atributos do máximo (base + bônus de atributo)
 * e o arredondamento escolhido no editor. Pacote de código, sem motor de contas, usa metade do máximo.
 */
function lockNumber(res, text, sheet, round) {
  const max = resourceMax(res, sheet);
  const engine = SHEET.engine;
  if (!engine) return floor(max / 2);
  return Number(engine.evaluate(text, sheet, valueStatsOf(sheet), { round, extra: { max } })) || 0;
}

/** Quanto a barra precisa para destravar (tipo valor) ou quantas rodadas, turnos ou qual nível. */
const unlockAmount = (res, sheet) => {
  const cfg = lockConfig(res);
  return lockNumber(res, cfg.unlock.amount, sheet, cfg.round?.amount);
};

function setLocked(sheet, res, locked) {
  const next = { ...sheet, overheat: { ...normalizeOverheat(sheet), [res.overheat]: locked } };
  if (locked) return next;
  // Sem dados guardados (pacote de código, tipo valor): a ficha não ganha campo novo.
  const info = { ...(sheet.lockInfo || {}) };
  const had = res.key in info;
  delete info[res.key];
  // Destravou ainda em 0 (tempo, nível ou mestre): não trava de novo até a barra subir de 0.
  const stuck = lockConfig(res).unlock.type !== "valor" && (Number(sheet.bars?.[res.key]) || 0) <= 0;
  if (stuck) info[res.key] = { released: true };
  return had || stuck ? { ...next, lockInfo: info } : next;
}

export function clearOverheat(sheet) {
  return { ...sheet, overheat: Object.fromEntries(OVERHEAT_RESOURCES.map((r) => [r.overheat, false])) };
}

/** Tira a marca de "destravou em 0" das barras que já passaram de 0 (a próxima vez que zerarem, travam). */
export function clearReleased(sheet) {
  const info = sheet?.lockInfo;
  const gone = Object.keys(info || {}).filter((k) => info[k]?.released && (Number(sheet.bars?.[k]) || 0) > 0);
  if (!gone.length) return sheet;
  const next = { ...info };
  gone.forEach((k) => delete next[k]);
  return { ...sheet, lockInfo: next };
}

/** Descanso longo: destrava só as barras que o descanso destrava. */
export function clearOverheatOnRest(sheet) {
  let s = sheet;
  for (const r of OVERHEAT_RESOURCES) {
    if (lockConfig(r).restUnlocks) s = setLocked(s, r, false);
  }
  return clearReleased(s);
}

export function normalizeOverheat(sheet) {
  const o = sheet?.overheat || {};
  return Object.fromEntries(OVERHEAT_RESOURCES.map((r) => [r.overheat, !!o[r.overheat]]));
}

/** Trava a barra que chegou a 0: aplica o valor de `onZero` e guarda o que falta para destravar. */
export function syncOverheatFlags(sheet) {
  let s = { ...sheet, bars: { ...(sheet?.bars || {}) } };
  for (const r of OVERHEAT_RESOURCES) {
    if ((Number(s.bars[r.key]) || 0) > 0) {
      if (s.lockInfo?.[r.key]?.released) {
        const info = { ...s.lockInfo };
        delete info[r.key];
        s.lockInfo = info;
      }
      continue;
    }
    if (normalizeOverheat(s)[r.overheat] || s.lockInfo?.[r.key]?.released) continue;
    const cfg = lockConfig(r);
    const { type } = cfg.unlock;
    const amount = type === "valor" || type === "manual" ? 0 : floor(unlockAmount(r, s));
    s = setLocked(s, r, true);
    if (cfg.onZero.trim()) s.bars[r.key] = Math.min(resourceMax(r, s), Math.max(0, lockNumber(r, cfg.onZero, s, cfg.round?.onZero)));
    if (type === "valor") continue;
    // Um nível que o personagem já tem não chegaria nunca: destrava no próximo nível, no máximo.
    const level = type === "nivel" ? Math.max(amount, (Number(s.level) || 1) + 1) : null;
    s.lockInfo = {
      ...s.lockInfo,
      [r.key]: { at: Date.now(), roundsLeft: type === "rodadas" ? amount : null, turnsLeft: type === "turnos" ? amount : null, level },
    };
  }
  return s;
}

/** Destrava a barra que recuperou o valor pedido (só tipo valor). */
export function clearOverheatIfRecovered(sheet) {
  let s = sheet;
  for (const r of OVERHEAT_RESOURCES) {
    if (lockConfig(r).unlock.type !== "valor" || !normalizeOverheat(s)[r.overheat]) continue;
    if ((Number(s.bars?.[r.key]) || 0) >= unlockAmount(r, s)) s = setLocked(s, r, false);
  }
  return { ...s, overheat: normalizeOverheat(s) };
}

/** Desconta rodadas ou turnos das travas por tempo; ao chegar a 0, destrava. */
export function tickLocks(sheet, mode) {
  const field = mode === "round" ? "roundsLeft" : mode === "turnStart" ? "turnsLeft" : null;
  const log = [];
  let s = sheet;
  if (!field) return { sheet: s, log };
  for (const r of OVERHEAT_RESOURCES) {
    const info = s.lockInfo?.[r.key];
    if (!normalizeOverheat(s)[r.overheat] || !info || info[field] == null) continue;
    const left = Number(info[field]) - 1;
    if (left > 0) {
      s = { ...s, lockInfo: { ...s.lockInfo, [r.key]: { ...info, [field]: left } } };
    } else {
      s = setLocked(s, r, false);
      log.push(`${r.label} destravou.`);
    }
  }
  return { sheet: s, log };
}

/** Destrava uma barra à mão (o mestre). */
export function unlockBar(sheet, key) {
  const r = getResource(key);
  return r?.overheat ? setLocked(sheet, r, false) : sheet;
}

/** Barras travadas de uma ficha, com o que falta para destravar: `[{ res, status }]`. */
export function lockedBars(sheet) {
  return OVERHEAT_RESOURCES.map((res) => ({ res, status: lockStatus(sheet, res) })).filter((x) => x.status);
}

/** O que falta para a barra destravar, em texto curto; "" se não está travada. */
export function lockStatus(sheet, res) {
  if (!res?.overheat || !normalizeOverheat(sheet)[res.overheat]) return "";
  const { type } = lockConfig(res).unlock;
  const info = sheet.lockInfo?.[res.key] || {};
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  if (type === "rodadas" && info.roundsLeft != null) return `travada · ${plural(info.roundsLeft, "rodada", "rodadas")}`;
  if (type === "turnos" && info.turnsLeft != null) return `travada · ${plural(info.turnsLeft, "turno", "turnos")}`;
  if (type === "nivel") return `travada · até o nível ${info.level ?? floor(unlockAmount(res, sheet))}`;
  if (type === "manual") return "travada · até o mestre destravar";
  return `travada · até ${floor(unlockAmount(res, sheet))}`;
}

/** resource: chave, apelido ou chave de overheat (ex.: "pe"|"inata"|"ether"|"vigor") */
export function canSpendResource(sheet, resource) {
  const r = getResource(resource);
  if (!r || !r.overheat) return true;
  return !normalizeOverheat(sheet)[r.overheat];
}

/** Barras que se recuperam no início do turno: turnRegenPerLevel × nível, ou a conta turnRegen(ficha). */
export const REGEN_RESOURCES = RESOURCES.filter((r) => r.turnRegenPerLevel || r.turnRegen);

export function applyTurnRegen(sheet) {
  let s = clone(sheet);
  if (!s.bars) s.bars = {};
  const level = Number(s.level) || 1;
  const maxes = getBarMaxes(s);
  const locked = normalizeOverheat(s);
  for (const r of REGEN_RESOURCES) {
    if (r.overheat && locked[r.overheat] && lockConfig(r).regenWhileLocked === false) continue;
    const gain = r.turnRegen ? r.turnRegen(s) : r.turnRegenPerLevel * level;
    s.bars[r.key] = Math.min(maxes[r.key], (Number(s.bars[r.key]) || 0) + gain);
  }
  return clearReleased(clearOverheatIfRecovered(s));
}

/** Texto do pacote para o número que caiu no dado de teste (crítico, falha…), ou null. */
export function critEffect(d20) {
  return system.dice.criticals[Number(d20)] || null;
}

/** Regra do pacote que avisa o mestre conforme o total (no Cataclysm, o Air Break). Vale mesmo com crítico. */
export function isSpecialTotal(finalTotal) {
  const total = Number(finalTotal);
  return Number.isFinite(total) && !!system.dice.special?.test(total);
}

/**
 * Rola os dados de vida do level-up sem aplicar na ficha.
 * @returns {{ rolls: Array<{kind:string,value:number}>, gain: number, diceCount: number, steps: number, fisDelta: number }}
 */
export function rollLevelUpDice(fromLevel, toLevel, fisDelta = 0) {
  const steps = Math.max(0, (Number(toLevel) || 0) - (Number(fromLevel) || 0));
  const fisGain = Math.max(0, Math.floor(Number(fisDelta) || 0));
  const rolls = [];
  if (!LEVEL_UP.die) return { rolls, gain: 0, diceCount: 0, steps, fisDelta: fisGain };
  let gain = 0;
  for (let i = 0; i < steps; i++) {
    const v = rollDie(LEVEL_UP.die);
    rolls.push({ kind: "level", value: v });
    gain += v;
  }
  for (let i = 0; i < fisGain; i++) {
    const v = rollDie(LEVEL_UP.die);
    rolls.push({ kind: "fis", value: v });
    gain += v;
  }
  return { rolls, gain, diceCount: steps + fisGain, steps, fisDelta: fisGain };
}

/** Atributos para contas de valor (máximos, travas): base + bônus de atributo, sem modos (igual ao máximo da barra). */
function valueStatsOf(sheet) {
  const base = sheet?.stats || {};
  const stats = Object.fromEntries(Object.keys({ ...EMPTY_STATS, ...base }).map((k) => [k, Number(base[k] ?? EMPTY_STATS[k]) || 0]));
  sheetBonuses(sheet).forEach((b) => {
    if (b.target === "atributo" && b.key in stats) stats[b.key] += b.value;
  });
  return stats;
}

/** Atributos para rolar numa ficha: base + modos + bônus de atributo e de teste (igual a getRollStats, sem importar o modelo). */
function rollStatsOf(sheet) {
  const base = sheet?.stats || {};
  const mods = {};
  (sheet?.modes || []).filter((m) => m.active).forEach((m) => {
    Object.entries(m.modifiers || {}).forEach(([k, v]) => {
      mods[k] = (mods[k] || 0) + Number(v);
    });
  });
  const stats = Object.fromEntries(Object.keys({ ...EMPTY_STATS, ...base }).map((k) => [k, (Number(base[k]) || 0) + (Number(mods[k]) || 0)]));
  sheetBonuses(sheet).forEach((b) => {
    if ((b.target === "atributo" || b.target === "teste") && b.key in stats) stats[b.key] += b.value;
  });
  return stats;
}

/** Aviso quando uma conta pede mais dados do que o teto e a rolagem para nele. */
export const DICE_CAP_TEXT = `Limite de ${MAX_DICE} dados.`;

/** Rolagens da ficha (pacote personalizado); pacote de código não tem. */
export const SHEET_ROLLS = SHEET.rolls || [];

/** Rola a conta de uma rolagem da ficha. Rolagem que não existe vale 0, sem dados. */
export function rollSheetRoll(sheet, rollKey, roller) {
  const r = SHEET_ROLLS.find((x) => x.key === rollKey);
  const engine = SHEET.engine;
  if (!r || !engine) return { total: 0, dice: [], capped: false };
  return engine.roll(r.formula, sheet, rollStatsOf(sheet), { round: r.round, roller });
}

/**
 * Aplica o total de uma rolagem nas barras dela: soma ou subtrai, entre 0 e o máximo.
 * Recusa se alguma barra a diminuir estiver travada.
 */
export function applyRollToBars(sheet, rollKey, total) {
  const r = SHEET_ROLLS.find((x) => x.key === rollKey);
  if (!r) return { error: "Rolagem não encontrada." };
  const value = Number(total) || 0;
  const targets = r.targets.map((t) => ({ ...t, res: getResource(t.bar) })).filter((t) => t.res);
  for (const t of targets) {
    if (t.op === "subtrair" && !canSpendResource(sheet, t.res.key)) return { error: `${t.res.label} está travada.` };
  }
  let s = { ...sheet, bars: { ...(sheet?.bars || {}) } };
  const changes = [];
  for (const { res, op } of targets) {
    const from = Number(s.bars[res.key]) || 0;
    const to = Math.min(resourceMax(res, s), Math.max(0, from + (op === "subtrair" ? -value : value)));
    s.bars[res.key] = to;
    changes.push({ key: res.key, from, to });
  }
  s = clearOverheatIfRecovered(syncOverheatFlags(s));
  return { sheet: s, changes };
}

/** Barras com vida por nível escrita como conta, na ordem do sistema. */
export const levelGainResources = () => RESOURCES.filter((r) => r.levelGain && r.fixedMax == null);

/**
 * Vida por nível escrita como conta: rola a conta de cada barra com `levelGain`, uma vez por nível ganho,
 * com a ficha já com os pontos distribuídos e NIVEL = nível final.
 * @returns {Array<{ key: string, label: string, rolls: Array<{ level: number, total: number, dice: Array<{sides:number,value:number}>, capped?: true }>, gain: number }>}
 * `capped`: a conta pedia mais de 100 dados e parou em 100.
 */
export function rollLevelUpGains(sheetAfterPoints, fromLevel, toLevel, roller) {
  const engine = SHEET.engine;
  if (!engine) return [];
  const steps = Math.max(0, (Number(toLevel) || 0) - (Number(fromLevel) || 0));
  const final = { ...sheetAfterPoints, level: Number(toLevel) || Number(sheetAfterPoints?.level) || 1 };
  const stats = rollStatsOf(final);
  return levelGainResources().map((r) => {
    const rolls = [];
    for (let i = 0; i < steps; i++) {
      const { total, dice, capped } = engine.roll(r.levelGain, final, stats, { round: r.levelGainRound, roller });
      rolls.push({ level: (Number(fromLevel) || 0) + i + 1, total, dice, ...(capped ? { capped } : {}) });
    }
    return { key: r.key, label: r.label, rolls, gain: rolls.reduce((n, x) => n + x.total, 0) };
  });
}

/**
 * Level-up PV: (níveis ganhos + Δ do atributo de vida) dados de vida → maxHp e hp.
 * Não usa o total do atributo nem bônus de modos — só o que foi ganho na base neste level-up.
 * Sem dado de vida, o máximo segue a conta do sistema e a vida atual sobe junto com ele.
 * Também atualiza máximos PE/Éter/Vigor por nível.
 *
 * @param {object} sheet
 * @param {number} fromLevel
 * @param {number} toLevel
 * @param {{ fisDelta?: number, rolls?: Array<{kind:string,value:number}>, gain?: number, gains?: ReturnType<typeof rollLevelUpGains> }} [opts]
 *   `gains`: vida por nível escrita como conta (barras com `levelGain`); soma no máximo-base em vez do dado de vida.
 */
export function applyLevelUpHp(sheet, fromLevel, toLevel, { fisDelta = 0, rolls: preRolls, gain: preGain, gains } = {}) {
  const s = clone(sheet);
  if (!s.bars) s.bars = {};
  const stats = migrateStats(s.stats || {});
  s.stats = stats;
  const fisGain = Math.max(0, Math.floor(Number(fisDelta) || 0));

  let rolls;
  let gain;
  if (Array.isArray(gains)) {
    rolls = [];
    gain = 0;
  } else if (Array.isArray(preRolls) && preRolls.length > 0) {
    rolls = preRolls.map((r) => ({ kind: r.kind || "level", value: Number(r.value) || 0 }));
    gain = preGain != null ? Number(preGain) || 0 : rolls.reduce((sum, r) => sum + (Number(r.value) || 0), 0);
  } else {
    const rolled = rollLevelUpDice(fromLevel, toLevel, fisGain);
    rolls = rolled.rolls;
    gain = rolled.gain;
  }

  const oldMax = Number(s.bars.maxHp) || Number(s.bars.hp) || 0;
  const oldHp = Number(s.bars.hp) || 0;
  const snapshot = {
    fromLevel: Number(fromLevel) || 0,
    toLevel: Number(toLevel) || 0,
    deltas: {}, // filled by caller
    fisDelta: fisGain,
    rolls,
    gain,
    diceCount: rolls.length,
    maxHpBefore: oldMax,
    hpBefore: oldHp,
    at: Date.now(),
  };
  // Máximos por nível: guarda o anterior como "<maxKey>Before" (ex.: maxInataBefore).
  const perLevelRes = RESOURCES.filter((r) => r.perLevel && r.fixedMax == null);
  for (const r of perLevelRes) {
    snapshot[`${r.maxKey}Before`] = Number(s.bars[r.maxKey]) || (Number(fromLevel) || 1) * r.perLevel;
  }

  s.level = Number(toLevel) || s.level;
  if (LEVEL_UP.die && !Array.isArray(gains)) {
    const newMax = oldMax + gain;
    s.bars.maxHp = newMax;
    s.bars.hp = Math.min(newMax, oldHp + gain);
  } else {
    const hp = getResource("hp");
    const before = resourceMax(hp, sheet);
    const after = resourceMax(hp, s);
    snapshot.maxHpBefore = Number(s.bars.maxHp) || 0;
    s.bars.hp = Math.min(after, oldHp + Math.max(0, after - before));
  }
  for (const r of perLevelRes) s.bars[r.maxKey] = (Number(toLevel) || 1) * r.perLevel;
  // Barras com conta por nível: o máximo-base (gravado ou o padrão) e o valor atual vão para o snapshot.
  const gained = Array.isArray(gains) ? gains.filter((g) => RESOURCES.some((r) => r.key === g.key)) : [];
  const baseMax = (r) => Number(sheet.bars?.[r.maxKey]) || resourceDefaultMax(r, sheet, Number(fromLevel) || 1);
  for (const g of gained) {
    const r = RESOURCES.find((x) => x.key === g.key);
    snapshot[`${r.maxKey}Before`] = baseMax(r);
    snapshot[`${r.key}Before`] = Number(sheet.bars?.[r.key]) || 0;
  }
  if (gained.length) snapshot.gains = gained.map(({ key, label, rolls, gain: g }) => ({ key, label, rolls, gain: g }));

  for (const g of gained) {
    const r = RESOURCES.find((x) => x.key === g.key);
    s.bars[r.maxKey] = snapshot[`${r.maxKey}Before`] + (Number(g.gain) || 0);
    s.bars[r.key] = Math.min(resourceMax(r, s), (Number(sheet.bars?.[r.key]) || 0) + (Number(g.gain) || 0));
  }
  let unlocked = s;
  for (const r of OVERHEAT_RESOURCES) {
    const cfg = lockConfig(r);
    if (cfg.unlock.type !== "nivel" || !normalizeOverheat(unlocked)[r.overheat]) continue;
    // O nível de destrave é calculado ao travar (lockInfo); sem ele (dados antigos), a conta é feita agora.
    const target = s.lockInfo?.[r.key]?.level ?? floor(unlockAmount(r, s));
    if ((Number(s.level) || 1) >= target) unlocked = setLocked(unlocked, r, false);
  }
  return { sheet: clearReleased(unlocked), rolls, gain, fromLevel, toLevel, fisDelta: fisGain, diceCount: rolls.length, snapshot };
}

export function needsInitialStatBeforeLevelUp(sheet) {
  const level = Number(sheet?.level) || 0;
  const initial = (sheet?.characterInfo || {}).initialStat;
  if (!LEVEL_UP.auto || CORE_STATS.includes(initial)) return false;
  if (LEVEL_UP.initialOptionalFrom && level >= LEVEL_UP.initialOptionalFrom) return false;
  return true;
}

/**
 * Desfaz o último registro de levelUpHistory (stats + HP + nível + máximos).
 * @returns {{ ok: boolean, sheet?: object, error?: string }}
 */
export function undoLastLevelUp(sheet) {
  const history = Array.isArray(sheet?.levelUpHistory) ? sheet.levelUpHistory : [];
  if (history.length === 0) {
    return { ok: false, error: "Não há level-up para desfazer." };
  }
  const last = history[history.length - 1];
  const s = clone(sheet);
  if (!s.stats) s.stats = { ...EMPTY_STATS };
  if (!s.bars) s.bars = {};

  const deltas = last.deltas || {};
  Object.entries(deltas).forEach(([k, v]) => {
    const n = Number(v) || 0;
    if (!n) return;
    s.stats[k] = Math.max(0, (Number(s.stats[k]) || 0) - n);
  });

  s.level = Number(last.fromLevel) || s.level;
  const gain = Number(last.gain) || 0;
  if (last.maxHpBefore != null) {
    s.bars.maxHp = Number(last.maxHpBefore) || 0;
  } else {
    s.bars.maxHp = Math.max(0, (Number(s.bars.maxHp) || 0) - gain);
  }
  if (last.hpBefore != null) {
    // maxHpBefore 0: o máximo não era gravado, seguia a conta do sistema.
    s.bars.hp = last.maxHpBefore === 0 ? Number(last.hpBefore) || 0 : Math.min(Number(s.bars.maxHp) || 0, Number(last.hpBefore) || 0);
  } else {
    s.bars.hp = Math.min(Number(s.bars.maxHp) || 0, Math.max(0, (Number(s.bars.hp) || 0) - gain));
  }
  for (const r of RESOURCES.filter((x) => x.perLevel && x.fixedMax == null)) {
    const before = last[`${r.maxKey}Before`];
    s.bars[r.maxKey] = before != null ? Number(before) : (Number(s.level) || 1) * r.perLevel;
  }

  for (const r of RESOURCES.filter((x) => x.levelGain && x.fixedMax == null)) {
    if (last[`${r.maxKey}Before`] != null) s.bars[r.maxKey] = Number(last[`${r.maxKey}Before`]) || 0;
    if (last[`${r.key}Before`] != null) s.bars[r.key] = Number(last[`${r.key}Before`]) || 0;
  }

  s.levelUpHistory = history.slice(0, -1);
  return { ok: true, sheet: s };
}

export function normalizeEffect(effect = {}) {
  return {
    id: effect.id ?? Date.now(),
    name: effect.name || "",
    description: effect.description || "",
    rounds: Number(effect.rounds) || 0,
    damage: Number(effect.damage) || 0,
    effect: effect.effect || "",
    drainType: effect.drainType || "",
    drainAmount: Number(effect.drainAmount) || 0,
    tickMode: ["turnStart", "turnEnd", "round"].includes(effect.tickMode)
      ? effect.tickMode
      : "turnEnd",
    sourceAreaId: effect.sourceAreaId || null,
    continuous: !!effect.continuous,
  };
}

/**
 * Aplica um tick de efeitos filtrados por tickMode.
 * @returns {{ sheet, log: string[] }}
 */
export function tickEffects(sheet, tickMode) {
  let s = clone(sheet);
  if (!s.bars) s.bars = {};
  const log = [];
  const next = [];
  for (const raw of s.effects || []) {
    const ef = normalizeEffect(raw);
    if (ef.tickMode !== tickMode) {
      next.push(ef);
      continue;
    }
    if (ef.damage > 0) {
      s.bars.hp = Math.max(0, (Number(s.bars.hp) || 0) - ef.damage);
      log.push(`${ef.name || "Efeito"}: -${ef.damage} ${resourceName(getResource("hp"))}`);
    }
    if (ef.drainType && ef.drainAmount > 0) {
      const barKey = getResource(ef.drainType)?.key;
      if (barKey) {
        s.bars[barKey] = Math.max(0, (Number(s.bars[barKey]) || 0) - ef.drainAmount);
        log.push(`${ef.name || "Efeito"}: -${ef.drainAmount} ${resourceName(getResource(barKey))}`);
      }
    }
    if (ef.rounds > 0) {
      ef.rounds -= 1;
      if (ef.rounds <= 0) {
        log.push(`${ef.name || "Efeito"} expirou`);
        continue;
      }
    }
    next.push(ef);
  }
  s.effects = next;
  s = syncOverheatFlags(s);
  return { sheet: s, log };
}

/**
 * Um momento do controle de rodadas numa ficha: regeneração (se pedida), depois, para cada momento,
 * a contagem das travas e os efeitos. As travas contam antes dos efeitos, para que uma barra
 * zerada por um efeito agora não perca já uma rodada.
 * @returns {{ sheet, logs: string[] }}
 */
export function tickSheet(sheet, modes, withRegen) {
  let s = sheet;
  const logs = [];
  if (withRegen && REGEN_RESOURCES.length) {
    s = applyTurnRegen(s);
    logs.push(`Regen ${REGEN_RESOURCES.map(resourceName).join("/")}`);
  }
  for (const mode of modes) {
    const locks = tickLocks(s, mode);
    s = locks.sheet;
    logs.push(...locks.log);
    const result = tickEffects(s, mode);
    s = result.sheet;
    logs.push(...result.log);
  }
  return { sheet: s, logs };
}
