/** Prêmios da sessão, a partir das rolagens e conversas que a mesa toda viu. */

/** Quem tem o maior valor, se chegar ao mínimo. Empate divide o prêmio. */
function winners(people, score, min) {
  const best = Math.max(...people.map(score));
  return best >= min ? { best, who: people.filter((p) => score(p) === best).map((p) => p.name) } : null;
}

const times = (n) => (n === 1 ? "1 vez" : `${n} vezes`);

/** @returns {{ id: string, icon: string, title: string, who: string[], detail: string }[]} */
export function buildAwards(entries, { gmUsername = "", under = false } = {}) {
  const people = new Map();
  for (const e of [...entries].sort((a, b) => a.timestamp - b.timestamp)) {
    const isRoll = e.kind === "roll" || e.kind === "initiative";
    if (!e.roller || e.roller === gmUsername || e.visibility !== "all" || (!isRoll && e.kind !== "chat")) continue;
    const p = people.get(e.roller) || { name: e.roller, rolls: 0, naturals: [], top: -Infinity, chats: 0 };
    people.set(e.roller, p);
    p.name = e.characterName || p.name;
    if (!isRoll) {
      p.chats++;
      continue;
    }
    p.rolls++;
    p.top = Math.max(p.top, Number(e.total) || 0);
    if (e.natural) p.naturals.push(e.natural);
  }
  const all = [...people.values()];
  if (!all.some((p) => p.rolls)) return [];

  const [good, bad] = under ? [1, 20] : [20, 1];
  const count = (value) => (p) => p.naturals.filter((n) => n === value).length;
  const average = (p) => (p.naturals.length >= 3 ? p.naturals.reduce((a, b) => a + b) / p.naturals.length : -1);
  const list = [
    ["king", "👑", `Rei do ${good}`, winners(all, count(good), 1), (n) => `${good} natural ${times(n)}`],
    ["unlucky", "💀", "Mais azarado", winners(all, count(bad), 1), (n) => `${bad} natural ${times(n)}`],
    ["roller", "🎲", "Quem mais rolou", winners(all, (p) => p.rolls, 2), (n) => `${n} rolagens`],
    !under && ["top", "💥", "Maior resultado", winners(all, (p) => p.top, 1), (n) => `total ${n}`],
    !under && ["hot", "🔥", "Mão quente", winners(all, average, 0), (n) => `média ${n.toFixed(1).replace(".", ",")} no d20`],
    ["chat", "💬", "Tagarela", winners(all, (p) => p.chats, 5), (n) => `${n} mensagens`],
  ];
  return list
    .filter((a) => a && a[3])
    .map(([id, icon, title, win, detail]) => ({ id, icon, title, who: win.who, detail: detail(win.best) }));
}
