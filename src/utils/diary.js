import { buildAwards } from "./awards";

const day = (ms) => new Date(ms).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
const unique = (list) => [...new Set(list.filter(Boolean))];

function duration(ms) {
  const minutes = Math.round(ms / 60000);
  const h = Math.floor(minutes / 60);
  return h ? `${h}h${String(minutes % 60).padStart(2, "0")}` : `${minutes} min`;
}

/**
 * Resumo automático de uma sessão, a partir da conversa e das rolagens da mesa.
 * Rolagens secretas ficam de fora, porque o mestre pode mostrar o diário aos jogadores.
 * Devolve "" quando nada aconteceu.
 */
export function buildDiary(entries, options) {
  const list = [...entries].sort((a, b) => a.timestamp - b.timestamp);
  const rolls = list.filter((e) => (e.kind === "roll" || e.kind === "initiative") && e.visibility === "all");
  const events = (type) => list.filter((e) => e.kind === "event" && e.type === type).map((e) => e.text);
  if (!rolls.length && !list.some((e) => e.kind === "event")) return "";

  const who = (r) => r.characterName || r.roller;
  const lines = [`${day(list[0].timestamp)}, ${duration(list.at(-1).timestamp - list[0].timestamp)} de jogo.`];
  const section = (title, items) => {
    if (items.length) lines.push("", `${title}:`, ...items.map((i) => `- ${i}`));
  };

  const present = unique(rolls.map(who));
  if (present.length) lines.push(`Na mesa: ${present.join(", ")}.`);
  section("Cenas", unique(events("scene")));
  section("Imagens mostradas", unique(events("handout")));
  section(
    "Rolagens marcantes",
    rolls
      .filter((r) => r.natural === 20 || r.natural === 1)
      .map((r) => `${who(r)} tirou ${r.natural === 20 ? "20" : "1"} natural em "${r.diceString}" (total ${r.total})`)
  );
  section("Quem caiu", events("down"));
  section("Níveis", events("level"));
  section(
    "Prêmios",
    buildAwards(list, options).map((a) => `${a.icon} ${a.title}: ${a.who.join(" e ")} (${a.detail})`)
  );
  if (rolls.length) {
    const best = rolls.reduce((a, b) => (b.total > a.total ? b : a));
    lines.push("", `${rolls.length} rolagens. A maior foi de ${who(best)}: ${best.total} em "${best.diceString}".`);
  }
  return lines.join("\n");
}
