/** Efeitos dos extremos do d20: 1 e 20 piscam a tela, 2 e 19 piscam só em volta do dado. */
import { system } from "../systems";
import "./rollFx.css";

const GOOD = { 20: "max", 19: "high", 2: "low", 1: "min" };
const UNDER = { 1: "max", 2: "high", 19: "low", 20: "min" }; // rolar abaixo: número baixo é bom

/** Tom do d20: "max" (20), "high" (19), "low" (2), "min" (1) ou "". Em sistemas de rolar abaixo, ao contrário. */
export function dieTone(die) {
  if (!die || die.dropped || die.sides !== 20) return "";
  return (system.dice.rollUnder ? UNDER : GOOD)[die.value] || "";
}

function showOnce(className, style = {}) {
  const el = document.createElement("div");
  el.className = className;
  el.setAttribute("aria-hidden", "true");
  Object.assign(el.style, style);
  el.addEventListener("animationend", () => el.remove());
  setTimeout(() => el.remove(), 3000); // aba escondida não termina animações
  document.body.append(el);
}

/** Pisca a tela se algum d20 que valeu deu 1 ou 20. */
export function flashScreen(dice) {
  const tone = dice.map(dieTone).find((t) => t === "max" || t === "min");
  if (!tone) return;
  document.querySelectorAll(".roll-flash").forEach((el) => el.remove());
  showOnce(`roll-flash roll-flash--${tone}`);
}

/** Aura em volta de um dado 3D, no ponto da tela em que ele parou. */
export function auraAt(x, y, size, tone) {
  showOnce(`roll-aura roll-aura--${tone}`, { left: `${x}px`, top: `${y}px`, width: `${size}px`, height: `${size}px` });
}
