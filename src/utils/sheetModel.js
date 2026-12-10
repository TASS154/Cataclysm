import { normalizeInventory } from "./loot";
import { normalizeAbilities, normalizeTraits } from "./sheetIO";
import {
  EMPTY_STATS,
  FOCUS,
  RESOURCES,
  applyShortRestBars,
  clearOverheat,
  clearOverheatOnRest,
  clearOverheatIfRecovered,
  getBarMaxes,
  sheetBonuses,
  migrateStats,
  normalizeEffect,
  normalizeOverheat,
} from "./rampageRules";
import { system } from "../systems";

export const emptySheet = {
  name: "New Character",
  isMain: true,
  level: system.sheet.newSheet.level,
  image: "",
  bars: { ...system.sheet.newSheet.bars },
  stats: { ...EMPTY_STATS },
  skills: {},
  overheat: clearOverheat({}).overheat,
  lockInfo: {},
  characterInfo: {
    class: "",
    race: "",
    background: "",
    alignment: "",
    age: "",
    height: "",
    weight: "",
    dominantField: "",
    initialStat: "", // fis | des | men | car — +1 automático no level-up
  },
  abilities: [],
  inventory: [],
  equipment: {
    armorMode: "set",
    armorSet: { name: "", notes: "" },
    armorPieces: {
      head: "",
      chest: "",
      hands: "",
      legs: "",
      feet: "",
      accessory: "",
    },
    weapons: [],
    carried: [],
  },
  coins: Object.fromEntries(system.sheet.coins.map((c) => [c.key, 0])),
  traits: [],
  effects: [],
  notes: "",
  documents: [],
  galleryImages: [],
  lore: "",
  pendingNotices: [],
  caArmorMod: 0,
  modes: [],
  diceShortcuts: [],
  focusType: "inspiration", // "inspiration" | "certainty"
  focusPoints: 0,
  inspirationPoints: 0, // inspirações guardadas enquanto há Certeza (ver getFocus)
  pendingRollPower: null, // null | "inspiration" | "certainty"
  levelUpHistory: [],
  createdAt: 0,
  owner: "",
};

export function getEffectiveStats(sheet) {
  const base = sheet.stats || {};
  const modes = (sheet.modes || []).filter((m) => m.active);
  const mods = {};
  modes.forEach((m) => {
    Object.entries(m.modifiers || {}).forEach(([k, v]) => {
      mods[k] = (mods[k] || 0) + Number(v);
    });
  });
  const allKeys = Object.keys({ ...emptySheet.stats, ...base });
  const extra = {};
  sheetBonuses(sheet).forEach((b) => {
    if (b.target === "atributo") extra[b.key] = (extra[b.key] || 0) + b.value;
  });
  return Object.fromEntries(
    allKeys.map((k) => [k, (Number(base[k]) || 0) + (Number(mods[k]) || 0) + (extra[k] || 0)])
  );
}

/** Bônus das regras por escolha na ficha (vazio em pacote de código). */
export const getSheetBonuses = (sheet) => sheetBonuses(sheet);

const MAX_NOTICES = 20;

/** Devolve `next` com o que subiu desde `prev` acrescentado em `pendingNotices`. Sem motor de regras, devolve `next` como está. */
export function withBonusNotices(prev, next) {
  const engine = system.sheet.engine;
  if (!engine || !prev || !next) return next;
  const lines = engine.bonusNotices(sheetBonuses(prev), sheetBonuses(next));
  if (!lines.length) return next;
  const kept = Array.isArray(next.pendingNotices) ? next.pendingNotices : [];
  const added = lines.filter((l) => !kept.includes(l));
  if (!added.length) return next;
  return { ...next, pendingNotices: [...kept, ...added].slice(-MAX_NOTICES) };
}

/** Limpa os avisos já lidos. */
export const dismissNotices = (sheet) => ({ ...sheet, pendingNotices: [] });

/** Atributos crus da ficha (sem modos) mais os bônus de atributo e de teste das regras. Sem bônus, são os próprios `sheet.stats`. */
export function getRuleRollStats(sheet) {
  const bonuses = sheetBonuses(sheet).filter((b) => b.target === "atributo" || b.target === "teste");
  if (!bonuses.length) return sheet?.stats;
  const stats = { ...sheet.stats };
  bonuses.forEach((b) => {
    stats[b.key] = (Number(stats[b.key]) || 0) + b.value;
  });
  return stats;
}

/** Atributos para rolar: os efetivos mais os bônus de teste. */
export function getRollStats(sheet) {
  const stats = getEffectiveStats(sheet);
  sheetBonuses(sheet).forEach((b) => {
    if (b.target === "teste" && b.key in stats) stats[b.key] += b.value;
  });
  return stats;
}

/** Completa uma ficha vinda do banco com os campos que faltam. */
export function buildUpdatedSheet(found) {
  const migratedStats = migrateStats(found?.stats || {});
  return {
    ...emptySheet,
    ...found,
    bars: {
      ...emptySheet.bars,
      ...found.bars,
      ...Object.fromEntries(
        RESOURCES.filter((r) => r.fixedMax != null).flatMap((r) => [
          [r.key, found.bars?.[r.key] !== undefined ? found.bars[r.key] : emptySheet.bars[r.key]],
          [r.maxKey, r.fixedMax],
        ])
      ),
    },
    stats: migratedStats,
    overheat: normalizeOverheat(found),
    lockInfo: found.lockInfo && typeof found.lockInfo === "object" ? found.lockInfo : {},
    characterInfo: found.characterInfo || emptySheet.characterInfo,
    coins: found.coins || emptySheet.coins,
    skills: found.skills || {},
    inventory: normalizeInventory(found.inventory),
    equipment: {
      ...emptySheet.equipment,
      ...(found.equipment || {}),
      armorSet: {
        ...emptySheet.equipment.armorSet,
        ...(found.equipment?.armorSet || {}),
      },
      armorPieces: {
        ...emptySheet.equipment.armorPieces,
        ...(found.equipment?.armorPieces || {}),
      },
      weapons: Array.isArray(found.equipment?.weapons) ? found.equipment.weapons : [],
      carried: Array.isArray(found.equipment?.carried) ? found.equipment.carried : [],
    },
    abilities: normalizeAbilities(found.abilities || []),
    traits: normalizeTraits(found.traits || []),
    documents: found.documents || [],
    galleryImages: Array.isArray(found.galleryImages) ? found.galleryImages : [],
    lore: found.lore != null ? found.lore : "",
    pendingNotices: Array.isArray(found.pendingNotices) ? found.pendingNotices : [],
    modes: found.modes || [],
    diceShortcuts: found.diceShortcuts || [],
    focusType: found.focusType === "certainty" ? "certainty" : "inspiration",
    focusPoints: Number(found.focusPoints) || 0,
    inspirationPoints: Number(found.inspirationPoints) || 0,
    pendingRollPower: found.pendingRollPower || null,
    levelUpHistory: Array.isArray(found.levelUpHistory) ? found.levelUpHistory : [],
    effects: (found.effects || []).map((effect) => normalizeEffect(effect)),
  };
}

export const MAX_INSPIRATION = FOCUS.max;

/**
 * Inspiração e Certeza da ficha. As fichas antigas guardam só uma das duas
 * (focusType + focusPoints); a Inspiração que convive com a Certeza fica em inspirationPoints.
 */
export function getFocus(sheet) {
  const points = Number(sheet?.focusPoints) || 0;
  return sheet?.focusType === "certainty" && points > 0
    ? { certainty: points, inspiration: Number(sheet.inspirationPoints) || 0 }
    : { certainty: 0, inspiration: sheet?.focusType === "certainty" ? Number(sheet.inspirationPoints) || 0 : points };
}

export const focusActiveText = (kind) =>
  kind === "certainty"
    ? `${FOCUS.certainty}: o próximo teste dará ${FOCUS.certaintyValue}.`
    : `${FOCUS.inspiration}: o próximo teste terá vantagem.`;

export function withFocus(sheet, { certainty, inspiration }) {
  return certainty > 0
    ? { ...sheet, focusType: "certainty", focusPoints: certainty, inspirationPoints: inspiration }
    : { ...sheet, focusType: "inspiration", focusPoints: inspiration, inspirationPoints: 0 };
}

function isCharacterHealthyForLongRest(sheet) {
  const maxes = getBarMaxes(sheet);
  const bars = sheet?.bars || {};
  const hasIncompleteBar = RESOURCES.filter((r) => r.restOnRest).some(
    (r) => (Number(bars[r.key]) || 0) < maxes[r.key]
  );
  const hasNegativeStates = Array.isArray(sheet?.effects) && sheet.effects.length > 0;
  return !hasIncompleteBar && !hasNegativeStates;
}

export function applyShortRest(sheet) {
  return clearOverheatIfRecovered(applyShortRestBars(sheet));
}

export function applyLongRest(sheet) {
  const s = JSON.parse(JSON.stringify(sheet));
  if (!s.bars) s.bars = {};
  const maxes = getBarMaxes(s);
  const healthyBeforeRest = isCharacterHealthyForLongRest(s);

  if (!healthyBeforeRest) {
    RESOURCES.filter((r) => r.restOnRest).forEach((r) => {
      s.bars[r.key] = maxes[r.key];
    });
    s.effects = [];
    return clearOverheatOnRest(s);
  }

  if (!FOCUS.inspiration) return s;
  const focus = getFocus(s);
  return withFocus(s, { ...focus, inspiration: Math.min(MAX_INSPIRATION, focus.inspiration + 1) });
}
