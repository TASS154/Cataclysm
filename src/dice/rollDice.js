import { parseFormula, rollFormula } from "../utils/dice";
import { loadSkin } from "./diceSets";
import { flashScreen } from "./rollFx";
import { fetchDiceSet } from "../services/diceSetService";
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

const OTHERS_KEY = "diceOthers";
/** Mostrar neste aparelho os dados 3D que as outras pessoas rolam. */
export const getShowOthers = () => localStorage.getItem(OTHERS_KEY) !== "off";
export const setShowOthers = (on) => localStorage.setItem(OTHERS_KEY, on ? "on" : "off");

let mySet = null; // conjunto personalizado em uso, ou null
let mySkin = null; // promessa com as imagens dele abertas
let rolling = 0; // rolagens próprias em andamento: têm preferência sobre as dos outros

export function setActiveDiceSet(set) {
  mySet = set;
  mySkin = set ? loadSkin(set) : null;
}

/** O que a mesa precisa para repetir os dados desta rolagem na tela dos outros. */
export const tableDice = (roll) => ({
  sides: roll.dice.map((d) => d.sides),
  ...(mySet ? { diceSet: { id: mySet.id, at: mySet.updatedAt || 0, color: mySet.color, ink: mySet.ink } } : {}),
});

/** Baixa a parte 3D antes da primeira rolagem. */
export function preloadDice() {
  if (getDiceMode() === "3d") loadBox().catch(() => {});
}

function fits3d(sides) {
  // O d100 são dois dados, e o d12 é o sólido mais caro de calcular.
  const pieces = sides.reduce((n, s) => n + (s === 100 || s === 12 ? 2 : 1), 0);
  return pieces > 0 && pieces <= MAX_3D && sides.every((s) => SOLIDS.includes(s));
}

/**
 * Repete na tela a rolagem que outra pessoa fez, com os dados dela.
 * `entry` é a rolagem da mesa. Só um extra: se não der, nada acontece.
 */
export async function showThrow(entry) {
  const { sides, results } = entry;
  if (getDiceMode() !== "3d" || !getShowOthers() || rolling || document.visibilityState !== "visible") return;
  if (!Array.isArray(sides) || sides.length !== results?.length || !fits3d(sides)) return;
  if (!sides.every((s, i) => results[i] >= 1 && results[i] <= s)) return;
  const set = entry.diceSet?.id ? await fetchDiceSet(entry.roller, entry.diceSet) : null;
  const [box, skin] = await Promise.all([loadBox(), set ? loadSkin(set) : null]);
  if (rolling) return;
  document.querySelector(".dice-caption")?.remove();
  const caption = document.createElement("div");
  caption.className = "dice-caption";
  caption.setAttribute("aria-hidden", "true"); // a conversa da mesa já anuncia o resultado
  caption.textContent = entry.characterName || entry.roller;
  document.body.append(caption);
  try {
    const dice = sides.map((s, i) => ({ sides: s, value: results[i], dropped: !!entry.dropped?.[i] }));
    await box.prepareThrow(sides, { wanted: results, skin }).play(dice);
    caption.textContent += `: ${entry.total}`;
  } finally {
    setTimeout(() => caption.remove(), 1600);
  }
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

  if (mode === "3d" && fits3d(sides)) {
    rolling++;
    document.querySelector(".dice-caption")?.remove();
    try {
      const [box, skin] = await Promise.all([loadBox(), mySkin]);
      const { values, play } = box.prepareThrow(sides, { wanted: forced ? [forced] : [], skin });
      const queue = [...values];
      const roll = rollFormula(formula, resolve, () => queue.shift());
      await play(roll.dice);
      flashScreen(roll.dice);
      return { ...roll, animation: "none" };
    } catch (err) {
      console.error("Dados 3D indisponíveis:", err);
      localStorage.setItem(KEY, "light");
      toast("Os dados 3D não funcionaram neste aparelho. Mudei para a animação leve.");
    } finally {
      rolling--;
    }
  }
  const roll = rollFormula(formula, resolve, forced ? () => forced : undefined);
  const animation = getDiceMode() === "instant" ? "none" : "light";
  if (animation === "light") setTimeout(() => flashScreen(roll.dice), TUMBLE_MS);
  else flashScreen(roll.dice);
  return { ...roll, animation };
}
