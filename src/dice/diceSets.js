/** Conjuntos de dados personalizados: cores, material, imagem de fundo e desenhos. */

/** `roughness` e `metalness` são do three.js; `opacity` e `glow` só onde o material precisa. */
export const MATERIALS = [
  { id: "plastic", label: "Plástico", roughness: 0.42, metalness: 0.05 },
  { id: "matte", label: "Fosco", roughness: 0.95, metalness: 0 },
  { id: "metal", label: "Metal", roughness: 0.28, metalness: 0.5 },
  { id: "glass", label: "Vidro", roughness: 0.08, metalness: 0.1, opacity: 0.76 },
  { id: "glow", label: "Brilhante", roughness: 0.5, metalness: 0, glow: 0.55 },
];
export const getMaterial = (id) => MATERIALS.find((m) => m.id === id) || MATERIALS[0];

/** Onde dá para desenhar: em todos, ou num dado só. O d100 usa o desenho do d10. */
export const ART_DICE = ["all", "d4", "d6", "d8", "d10", "d12", "d20"];

export const PRESETS = [
  { name: "Rubi", color: "#a3142b", ink: "#ffe9c7", material: "glass" },
  { name: "Esmeralda", color: "#0d7a52", ink: "#ffffff", material: "plastic" },
  { name: "Ouro velho", color: "#b98a2e", ink: "#1c1204", material: "metal" },
  { name: "Obsidiana", color: "#16161d", ink: "#c9a7ff", material: "matte" },
  { name: "Neon", color: "#0b2a4a", ink: "#5cf4ff", material: "glow" },
];

/** Limite do documento no banco é 1 MB; sobra folga para os outros campos. */
export const MAX_ART = 900000;

const isColor = (text) => /^#[0-9a-f]{6}$/i.test(text);
const isImage = (text) => typeof text === "string" && text.startsWith("data:image/");

export function normalizeSet(set = {}) {
  return {
    name: String(set.name || "").trim().slice(0, 60) || "Meus dados",
    color: isColor(set.color) ? set.color : "#8b6cf0",
    ink: isColor(set.ink) ? set.ink : "#ffffff",
    material: getMaterial(set.material).id,
    background: isImage(set.background) ? set.background : "",
    art: Object.fromEntries(ART_DICE.filter((d) => isImage(set.art?.[d])).map((d) => [d, set.art[d]])),
  };
}

export const artSize = (set) => [set.background, ...Object.values(set.art || {})].reduce((sum, t) => sum + (t?.length || 0), 0);

const loadImage = (src) =>
  new Promise((resolve) => {
    if (!src) return resolve(null);
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null); // sem a imagem, o dado sai só com a cor
    img.src = src;
  });

/** Conjunto com as imagens já abertas, pronto para pintar os dados. */
export async function loadSkin(set) {
  const { color, ink, material, background, art } = normalizeSet(set);
  const [back, ...drawings] = await Promise.all([background, ...ART_DICE.map((d) => art[d])].map(loadImage));
  return { color, ink, material, background: back, art: Object.fromEntries(ART_DICE.map((d, i) => [d, drawings[i]])) };
}
