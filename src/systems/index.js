/**
 * Registro de pacotes de sistema.
 *
 * Para adicionar um sistema: crie src/systems/<id>/index.js e registre-o em PACKS.
 * O sistema ativo é escolhido, nesta ordem, por:
 *   1. localStorage "rpgSystem" (útil para testar: localStorage.rpgSystem = "exemplo")
 *   2. variável de build VITE_RPG_SYSTEM (arquivo .env)
 *   3. DEFAULT_SYSTEM
 */
import cataclysm from "./cataclysm";
import exemplo from "./exemplo";

export const PACKS = { [cataclysm.id]: cataclysm, [exemplo.id]: exemplo };
export const DEFAULT_SYSTEM = "cataclysm";

function readChoice() {
  try {
    const stored = typeof localStorage !== "undefined" && localStorage.getItem("rpgSystem");
    if (stored && PACKS[stored]) return stored;
  } catch {
    /* localStorage indisponível */
  }
  const fromEnv = import.meta.env?.VITE_RPG_SYSTEM;
  if (fromEnv && PACKS[fromEnv]) return fromEnv;
  return DEFAULT_SYSTEM;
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
    ...def,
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
    dice: { initiative: "1d20", criticals: {}, isAirBreak: () => false, ...pack.dice },
    theme: pack.theme || {},
  };
}

/** Pacote ativo, já com campos opcionais preenchidos. */
export const system = normalize(PACKS[readChoice()]);

/** A página de lore só existe quando o pacote traz seções. */
export const hasLore = system.lore.sections.length > 0;

/** Cores do pacote: viram variáveis CSS que valem para o app inteiro. */
export function applySystemTheme(root = document.documentElement) {
  if (system.theme.accent) root.style.setProperty("--accent", system.theme.accent);
  if (system.theme.accent2) root.style.setProperty("--accent-2", system.theme.accent2);
}

export function listSystems() {
  return Object.values(PACKS).map(({ id, name, description }) => ({ id, name, description }));
}

export function setActiveSystem(id) {
  if (!PACKS[id]) throw new Error(`Sistema desconhecido: ${id}`);
  localStorage.setItem("rpgSystem", id);
  window.location.reload();
}
