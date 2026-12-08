import { parseFormula, rollFormula } from "../utils/dice";
import { flashScreen } from "./rollFx";
import { toast } from "../ui/feedback";

export const DICE_MODES = [
  { id: "3d", label: "3D" },
  { id: "light", label: "Leve" },
  { id: "instant", label: "Instantânea" },
];
const KEY = "diceMode";
const SOLIDS = [4, 6, 8, 10, 12, 20, 100];
/** Acima disto a física pesa em celulares; a rolagem usa a animação leve. */
const MAX_3D = 10;
/** Tempo que os números da animação leve giram antes de parar. */
export const TUMBLE_MS = 520;

export function getDiceMode() {
  const saved = localStorage.getItem(KEY);
  if (DICE_MODES.some((m) => m.id === saved)) return saved;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "3d";
}

export function setDiceMode(id) {
  localStorage.setItem(KEY, id);
  if (id === "3d") preloadDice();
}

const loadBox = () => import("./diceBox");

/** Baixa a parte 3D antes da primeira rolagem. */
export function preloadDice() {
  if (getDiceMode() === "3d") loadBox().catch(() => {});
}

/**
 * Rola uma fórmula no modo escolhido pelo usuário e termina quando os dados param.
 * No 3D o valor é o lado em que o dado parou; nos outros modos vem do gerador do navegador.
 * O resultado traz `animation`: "light" se a tela ainda deve animar os números.
 */
export async function rollDice(formula, resolve, { forced } = {}) {
  const parsed = parseFormula(formula, resolve);
  if (parsed.error) return parsed;
  const mode = getDiceMode();
  const sides = parsed.terms.filter((t) => t.type === "dice").flatMap((t) => Array(t.count).fill(t.sides));
  // O d100 são dois dados, e o d12 é o sólido mais caro de calcular.
  const pieces = sides.reduce((n, s) => n + (s === 100 || s === 12 ? 2 : 1), 0);

  if (mode === "3d" && pieces > 0 && pieces <= MAX_3D && sides.every((s) => SOLIDS.includes(s))) {
    try {
      const box = await loadBox();
      const { values, play } = box.prepareThrow(sides, { forced });
      const queue = [...values];
      const roll = rollFormula(formula, resolve, () => queue.shift());
      await play(roll.dice);
      flashScreen(roll.dice);
      return { ...roll, animation: "none" };
    } catch (err) {
      console.error("Dados 3D indisponíveis:", err);
      localStorage.setItem(KEY, "light");
      toast("Os dados 3D não funcionaram neste aparelho. Mudei para a animação leve.");
    }
  }
  const roll = rollFormula(formula, resolve, forced ? () => forced : undefined);
  const animation = getDiceMode() === "instant" ? "none" : "light";
  if (animation === "light") setTimeout(() => flashScreen(roll.dice), TUMBLE_MS);
  else flashScreen(roll.dice);
  return { ...roll, animation };
}
