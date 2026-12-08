/**
 * Registro de pacotes de sistema.
 *
 * Para adicionar um sistema: crie src/systems/<id>/index.js e registre-o em PACKS.
 * O sistema ativo é escolhido, nesta ordem, por:
 *   1. localStorage "rpgSystem" (pacote daqui, ou sistema criado pela tela e guardado em "rpgSystemData")
 *   2. variável de build VITE_RPG_SYSTEM (arquivo .env)
 *   3. DEFAULT_SYSTEM
 */
import cataclysm from "./cataclysm";
import exemplo from "./exemplo";
import { buildPack } from "./custom";
import { DEFAULT_COINS, DEFAULT_EQUIPMENT_SLOTS, DEFAULT_FOCUS, DEFAULT_INFO_FIELDS } from "./defaults";

export const PACKS = { [cataclysm.id]: cataclysm, [exemplo.id]: exemplo };
export const DEFAULT_SYSTEM = "cataclysm";

const CHOICE_KEY = "rpgSystem";
const DATA_KEY = "rpgSystemData";

/** Cópia local do sistema criado pela tela: o app abre com ela, sem esperar o banco. */
export function cachedSystem() {
  try {
    return JSON.parse(localStorage.getItem(DATA_KEY)) || null;
  } catch {
    return null;
  }
}

export const cacheSystem = (data) => localStorage.setItem(DATA_KEY, JSON.stringify(data));

function readPack() {
  try {
    const stored = typeof localStorage !== "undefined" && localStorage.getItem(CHOICE_KEY);
    if (stored && PACKS[stored]) return PACKS[stored];
    const data = stored && cachedSystem();
    if (data?.id === stored) return buildPack(data);
  } catch (err) {
    console.warn("Sistema de regras salvo não pôde ser aberto:", err);
  }
  return PACKS[import.meta.env?.VITE_RPG_SYSTEM] || PACKS[DEFAULT_SYSTEM];
}

const EMPTY = { sections: [], highlightPatterns: [] };

/** Preenche os campos opcionais da ficha (veja docs/SISTEMAS.md, "Ficha"). */
export function normalizeSheetDef(def = {}) {
  const attributes = (def.attributes || []).map((a) => ({ label: a.key.toUpperCase(), core: false, ...a }));
  const resources = (def.resources || []).map((r) => ({
    label: r.key,
    color: "bar-red",
    maxKey: `max${r.key[0].toUpperCase()}${r.key.slice(1)}`,
    maxEditable: r.fixedMax == null,
    aliases: [],
    restOnRest: false,
    ...r,
  }));
  return {
    migrateLegacyStats: () => null,
    derived: [],
    rollValue: null,
    skills: [],
    infoFields: DEFAULT_INFO_FIELDS,
    coins: DEFAULT_COINS,
    equipmentSlots: DEFAULT_EQUIPMENT_SLOTS,
    fieldDiscount: () => 0,
    abilityTypes: [{ value: "habilidade", label: "Habilidades", resource: null }],
    ...def,
    focus: { ...DEFAULT_FOCUS, ...def.focus },
    levelUp: { points: 3, auto: 1, die: 12, hpAttribute: null, ...def.levelUp },
    attributes,
    resources,
    newSheet: { level: 1, bars: {}, ...def.newSheet },
  };
}

function normalize(pack) {
  return {
    ...pack,
    name: pack.name || pack.id,
    lore: { title: "Lore", subtitle: "", ...EMPTY, ...pack.lore },
    rules: { title: "Regras", subtitle: "", ...EMPTY, ...pack.rules },
    sheet: normalizeSheetDef(pack.sheet),
    dice: { initiative: "1d20", test: "1d20", rollUnder: false, criticals: {}, special: null, ...pack.dice },
    theme: pack.theme || {},
  };
}

/** Pacote ativo, já com campos opcionais preenchidos. */
export const system = normalize(readPack());

/** A página de lore só existe quando o pacote traz seções. */
export const hasLore = system.lore.sections.length > 0;

/** Texto claro ou escuro, o que der mais contraste sobre a cor (#rrggbb). */
export function readableOn(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.18 ? "#0b1020" : "#ffffff";
}

/** Cores do pacote: viram variáveis CSS que valem para o app inteiro. */
export function applySystemTheme(root = document.documentElement) {
  if (system.theme.accent) {
    root.style.setProperty("--accent", system.theme.accent);
    root.style.setProperty("--on-accent", readableOn(system.theme.accent));
  }
  if (system.theme.accent2) root.style.setProperty("--accent-2", system.theme.accent2);
}

export function listSystems() {
  return Object.values(PACKS).map(({ id, name, description, data }) => ({ id, name, description, data }));
}

/** Use `switchSystem` (systemService), que também busca os sistemas criados pela tela. */
export function activateSystem(id) {
  if (!PACKS[id] && cachedSystem()?.id !== id) throw new Error(`Sistema desconhecido: ${id}`);
  localStorage.setItem(CHOICE_KEY, id);
  window.location.reload();
}

/** Sistema a que uma ficha pertence. As fichas anteriores a este campo são todas do sistema padrão. */
export const sheetSystemId = (sheet) => sheet?.systemId || DEFAULT_SYSTEM;
/** Uma ficha só entra em sessões do sistema em que foi feita. Sessões antigas também não anotavam o sistema. */
export const fitsSession = (sheet, session) => sheetSystemId(sheet) === sheetSystemId(session);
export const isFromActiveSystem = (sheet) => sheetSystemId(sheet) === system.id;
