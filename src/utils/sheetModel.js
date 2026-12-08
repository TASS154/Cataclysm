import { normalizeAbilities, normalizeTraits } from "./sheetIO";
import {
  EMPTY_STATS,
  RESOURCES,
  applyShortRestBars,
  clearOverheat,
  clearOverheatIfRecovered,
  getBarMaxes,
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
  overheat: clearOverheat({}).overheat,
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
  coins: { gold: 0, silver: 0 },
  traits: [],
  effects: [],
  notes: "",
  documents: [],
  galleryImages: [],
  lore: "",
  caArmorMod: 0,
  modes: [],
  diceShortcuts: [],
  focusType: "inspiration", // "inspiration" | "certainty"
  focusPoints: 0,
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
  return Object.fromEntries(
    allKeys.map((k) => [k, (Number(base[k]) || 0) + (Number(mods[k]) || 0)])
  );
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
    characterInfo: found.characterInfo || emptySheet.characterInfo,
    coins: found.coins || { gold: 0, silver: 0 },
    inventory: found.inventory || [],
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
    modes: found.modes || [],
    diceShortcuts: found.diceShortcuts || [],
    focusType: found.focusType === "certainty" ? "certainty" : "inspiration",
    focusPoints: Number(found.focusPoints) || 0,
    pendingRollPower: found.pendingRollPower || null,
    levelUpHistory: Array.isArray(found.levelUpHistory) ? found.levelUpHistory : [],
    effects: (found.effects || []).map((effect) => normalizeEffect(effect)),
  };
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
    return clearOverheat(s);
  }

  if (s.focusType === "certainty" && Number(s.focusPoints) > 0) {
    return s;
  }

  s.focusType = "inspiration";
  const current = Number(s.focusPoints) || 0;
  const next = Math.min(3, current + 1);
  s.focusPoints = next;

  return s;
}
