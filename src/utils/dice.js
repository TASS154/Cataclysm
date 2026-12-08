export const dieSides = { d4: 4, d6: 6, d8: 8, d10: 10, d12: 12, d20: 20, d100: 100 };

export const MAX_DICE = 100;

/** Inteiro uniforme de 1 a `sides` (sem o viés de Math.random/módulo). */
export function rollDie(sides) {
  const range = 2 ** 32;
  const ceiling = range - (range % sides);
  const buf = new Uint32Array(1);
  do crypto.getRandomValues(buf);
  while (buf[0] >= ceiling);
  return (buf[0] % sides) + 1;
}

const TERM = /([+-]?)(?:(\d*)d(\d+|%)(?:k([hl])(\d*))?|(\d+)|([a-zà-ú_][a-zà-ú_0-9]*))/iy;

/**
 * Lê uma fórmula: "2d6+3", "d20+FIS", "4d6kh3" (mantém os 3 maiores), "2d20kl1", "d%".
 * `resolve(nome)` devolve o valor de um atributo, ou null se não existir.
 * @returns {{ terms: object[] } | { error: string }}
 */
export function parseFormula(input, resolve = () => null) {
  const text = String(input || "").replace(/\s+/g, "");
  if (!text) return { error: "Digite uma fórmula, como 2d6+3." };
  const terms = [];
  let at = 0;
  let diceCount = 0;
  while (at < text.length) {
    TERM.lastIndex = at;
    const m = TERM.exec(text);
    if (!m || (at > 0 && !m[1])) return { error: `Não entendi "${text.slice(at)}" na fórmula.` };
    const sign = m[1] === "-" ? -1 : 1;
    if (m[3]) {
      const count = m[2] === "" ? 1 : Number(m[2]);
      const sides = m[3] === "%" ? 100 : Number(m[3]);
      diceCount += count;
      if (count < 1 || diceCount > MAX_DICE) return { error: `Role de 1 a ${MAX_DICE} dados por vez.` };
      if (sides < 2 || sides > 1000) return { error: "O dado precisa ter de 2 a 1000 lados." };
      const keep = m[4] ? { mode: m[4].toLowerCase(), count: Math.min(count, Number(m[5]) || 1) } : null;
      terms.push({ type: "dice", sign, count, sides, keep });
    } else if (m[6]) {
      terms.push({ type: "number", sign, value: Number(m[6]) });
    } else {
      const value = resolve(m[7]);
      if (value === null || value === undefined) return { error: `Não conheço o atributo "${m[7]}".` };
      terms.push({ type: "attribute", sign, name: m[7], value: Number(value) || 0 });
    }
    at = TERM.lastIndex;
  }
  return { terms };
}

/**
 * Rola uma fórmula.
 * `natural` é o valor do d20 quando a rolagem usa exatamente um d20 (para críticos); senão, null.
 */
export function rollFormula(input, resolve, roller = rollDie) {
  const parsed = parseFormula(input, resolve);
  if (parsed.error) return parsed;
  const dice = [];
  let modifier = 0;
  let total = 0;
  parsed.terms.forEach((term) => {
    if (term.type !== "dice") {
      modifier += term.sign * term.value;
      return;
    }
    const rolled = Array.from({ length: term.count }, () => ({
      sides: term.sides,
      value: roller(term.sides),
      sign: term.sign,
      dropped: false,
    }));
    if (term.keep) {
      const dir = term.keep.mode === "h" ? -1 : 1;
      [...rolled]
        .sort((a, b) => dir * (a.value - b.value))
        .slice(term.keep.count)
        .forEach((d) => (d.dropped = true));
    }
    rolled.forEach((d) => {
      if (!d.dropped) total += d.sign * d.value;
    });
    dice.push(...rolled);
  });
  const kept = dice.filter((d) => !d.dropped);
  const natural = kept.length === 1 && kept[0].sides === 20 ? kept[0].value : null;
  return { dice, modifier, total: total + modifier, natural, formula: String(input).trim() };
}

const FIRST_DICE = /(?:^|[^a-zà-ú0-9])(\d*d(?:\d+|%)(?:k[hl]\d*)?)(?![a-zà-ú0-9])/i;
const NEXT_TERM = /^\s*([+-])\s*(\d*d(?:\d+|%)(?:k[hl]\d*)?|\d+|[a-zà-ú_][a-zà-ú_0-9]*)(?![a-zà-ú0-9])/i;

/** Próxima rolagem de um texto livre e o que sobra depois dela, ou null. */
function nextDice(source, resolve) {
  const valid = (formula) => parseFormula(formula, resolve).terms?.some((t) => t.type === "dice");
  const first = FIRST_DICE.exec(source);
  if (!first) return null;
  let formula = first[1];
  let rest = source.slice(first.index + first[0].length);
  if (!valid(formula)) return { formula: "", rest };
  for (let m = NEXT_TERM.exec(rest); m && valid(formula + m[1] + m[2]); m = NEXT_TERM.exec(rest)) {
    formula += m[1] + m[2];
    rest = rest.slice(m[0].length);
  }
  return { formula, rest };
}

/**
 * Acha a rolagem num texto livre: "4d8 + sangramento" → "4d8"; "4d10 + Inata de dano" → "4d10+Inata".
 * Devolve "" quando não há dado para rolar.
 */
export function findDice(text, resolve) {
  const source = String(text || "").trim();
  // Uma fórmula inteira pode começar por atributo ou número, como "FIS+1d6".
  if (parseFormula(source, resolve).terms?.some((t) => t.type === "dice")) return source.replace(/\s+/g, "");
  return nextDice(source, resolve)?.formula || "";
}

/** Todas as rolagens citadas num texto, sem repetir. */
export function listDice(text, resolve, max = 6) {
  const found = new Set();
  let next = nextDice(String(text || ""), resolve);
  while (next && found.size < max) {
    if (next.formula) found.add(next.formula);
    next = nextDice(next.rest, resolve);
  }
  return [...found];
}

/** Procura atributo por chave ou rótulo, sem diferenciar maiúsculas. */
export function attributeResolver(stats, labels = {}) {
  return (name) => {
    const wanted = name.toLowerCase();
    const key = Object.keys({ ...labels, ...stats }).find(
      (k) => k.toLowerCase() === wanted || String(labels[k] || "").toLowerCase() === wanted
    );
    return key ? Number(stats?.[key]) || 0 : null;
  };
}
