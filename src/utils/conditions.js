import { system } from "../systems";

const DEFAULT_CONDITIONS = [
  { id: "caido", label: "Caído", icon: "⬇️" },
  { id: "atordoado", label: "Atordoado", icon: "💫" },
  { id: "envenenado", label: "Envenenado", icon: "🤢" },
  { id: "queimando", label: "Queimando", icon: "🔥" },
  { id: "sangrando", label: "Sangrando", icon: "🩸" },
  { id: "congelado", label: "Congelado", icon: "❄️" },
  { id: "preso", label: "Preso", icon: "⛓️" },
  { id: "cego", label: "Cego", icon: "🙈" },
  { id: "amedrontado", label: "Amedrontado", icon: "😱" },
  { id: "invisivel", label: "Invisível", icon: "👻" },
  { id: "inconsciente", label: "Inconsciente", icon: "💤" },
  { id: "protegido", label: "Protegido", icon: "🛡️" },
];

/** Condições que podem ser marcadas num token. O pacote de sistema pode trazer as suas. */
export const CONDITIONS = system.conditions?.length ? system.conditions : DEFAULT_CONDITIONS;

export const tokenConditions = (token) => CONDITIONS.filter((c) => (token?.conditions || []).includes(c.id));
