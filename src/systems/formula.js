/**
 * Contas escritas pelo mestre na tela, como "10 + DES" ou "(FOR - 10) / 2".
 * Aceita + - * / ( ), números com vírgula ou ponto, nomes e funções: mod(FOR), min(A; B), max(A; B), piso(A), teto(A).
 * Nada é executado como código: o texto vira uma árvore e só ela é calculada.
 */
import { MAX_DICE, rollDie } from "../utils/dice.js";

const TOKEN =/\s*(?:(\d+(?:[.,]\d+)?)|([a-zà-ú_][a-zà-ú_0-9]*)|([-+*/();×÷−]))/iy;
const SYMBOLS = { "×": "*", "÷": "/", "−": "-" };
const MAX_LENGTH = 200;
const MAX_SIDES = 1000;
const DIE_NAME = /^d\d+$/;
const DICE_SUFFIX = /^(.+)d(\d+)$/;
// A folga evita que 0,1 + 0,2 e afins caiam para o inteiro de baixo.
const ROUNDING = {
  baixo: (n) => Math.floor(n + 1e-9),
  cima: (n) => Math.ceil(n - 1e-9),
  proximo: (n) => Math.round(n + 1e-9),
};

export const FUNCTIONS = {
  min: Math.min,
  max: Math.max,
  piso: Math.floor,
  teto: Math.ceil,
};

/** Compara nomes sem diferenciar maiúsculas nem acentos. */
export const plain = (text) =>
  String(text || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim()
    .toLowerCase();

function tokenize(text) {
  const tokens = [];
  let at = 0;
  const source = text.trimEnd();
  while (at < source.length) {
    TOKEN.lastIndex = at;
    const m = TOKEN.exec(source);
    if (!m) throw new Error(`Não entendi "${source.slice(at).trim()}".`);
    if (m[1]) tokens.push({ number: Number(m[1].replace(",", ".")) });
    else if (m[2]) tokens.push({ name: m[2] });
    else tokens.push({ op: SYMBOLS[m[3]] || m[3] });
    at = TOKEN.lastIndex;
  }
  return tokens;
}

/**
 * @param {string} text
 * @param {string[]} names nomes aceitos (atributos, NIVEL…)
 * @param {Record<string, Function>} [extra] funções além das comuns, como mod
 * @param {{ round?: "baixo"|"cima"|"proximo", dice?: boolean }} [options]
 *   `round` escolhe o arredondamento (padrão: para baixo); `dice: true` deixa a conta rolar dados.
 * @returns {{ run: (values: Record<string, number>) => number, roll?: Function } | { error: string }}
 *   `run` recebe os valores pelo nome simplificado (ver `plain`) e arredonda o resultado; dado vale 0 nele.
 *   Com `dice: true` vem também `roll(values, roller)`, que devolve `{ total, dice: [{ sides, value }], capped }`.
 */
export function compileFormula(text, names = [], extra = {}, options = {}) {
  const source = String(text ?? "");
  if (!source.trim()) return { error: "Escreva uma conta, como 10 + NIVEL." };
  if (source.length > MAX_LENGTH) return { error: "A conta é longa demais." };
  const known = new Set(names.map(plain));
  const functions = { ...FUNCTIONS, ...extra };
  let tokens;
  let at = 0;
  const isOp = (...ops) => ops.includes(tokens[at]?.op);
  const expectClose = () => {
    if (!isOp(")")) throw new Error("Falta fechar um parêntese.");
    at += 1;
  };

  const sum = () => {
    let left = product();
    while (isOp("+", "-")) {
      const { op } = tokens[at++];
      const [a, b] = [left, product()];
      left = op === "+" ? (v) => a(v) + b(v) : (v) => a(v) - b(v);
    }
    return left;
  };
  const product = () => {
    let left = unary();
    while (isOp("*", "/")) {
      const { op } = tokens[at++];
      const [a, b] = [left, unary()];
      left = op === "*" ? (v) => a(v) * b(v) : (v) => a(v) / b(v);
    }
    return left;
  };
  const unary = () => {
    if (isOp("-")) {
      at += 1;
      const value = unary();
      return (v) => -value(v);
    }
    if (isOp("(")) {
      at += 1;
      const inner = sum();
      expectClose();
      return withDice(inner);
    }
    const token = tokens[at++];
    if (!token) throw new Error("A conta está incompleta.");
    if (token.number !== undefined) return withDice(() => token.number);
    if (!token.name) throw new Error(`"${token.op}" está fora do lugar.`);
    const name = plain(token.name);
    if (isOp("(")) {
      const fn = Object.hasOwn(functions, name) && functions[name];
      if (!fn) throw new Error(`Não conheço a função "${token.name}".`);
      at += 1;
      const args = [sum()];
      while (isOp(";")) {
        at += 1;
        args.push(sum());
      }
      expectClose();
      return withDice((v) => fn(...args.map((a) => a(v))));
    }
    if (DIE_NAME.test(name)) return diceNode(() => 1, Number(name.slice(1)));
    if (!known.has(name)) {
      const split = splitNameDice(name, known);
      if (split) return diceNode((v) => Number(v[split.name]) || 0, split.sides);
      throw new Error(`Não conheço "${token.name}".`);
    }
    return (v) => Number(v[name]) || 0;
  };

  // Depois de um número ou de um grupo, um "d8" colado vira dado: 3d8, (NIVEL+1)d4, mod(FOR)d6.
  const withDice = (count) => {
    const next = tokens[at];
    if (!next?.name || !DIE_NAME.test(plain(next.name))) return count;
    at += 1;
    return diceNode(count, Number(plain(next.name).slice(1)));
  };

  // Nó de dado: a conta dá a quantidade, que sai inteira, de 0 a 100. Fora de uma rolagem, o dado vale 0.
  const diceNode = (count, sides) => {
    if (sides < 2 || sides > MAX_SIDES) throw new Error(`O dado d${sides} não existe. Use de d2 a d${MAX_SIDES}.`);
    hasDice = true;
    return (v) => {
      if (!session) return 0;
      const wanted = Math.floor(count(v) + 1e-9);
      const amount = Math.min(MAX_DICE, Math.max(0, Number.isFinite(wanted) ? wanted : 0));
      if (wanted > MAX_DICE) session.capped = true;
      let total = 0;
      for (let i = 0; i < amount; i += 1) {
        const value = session.roller(sides);
        session.dice.push({ sides, value });
        total += value;
      }
      return total;
    };
  };

  let hasDice = false;
  let session = null;
  const round = ROUNDING[options.round] || ROUNDING.baixo;
  const finish = (result) => (Number.isFinite(result) ? round(result) : 0);

  try {
    tokens = tokenize(source);
    const tree = sum();
    if (at < tokens.length) throw new Error(`Falta um sinal antes de "${tokens[at].name ?? tokens[at].number ?? tokens[at].op}".`);
    if (hasDice && options.dice !== true) return { error: "Este campo não rola dados. Use uma rolagem." };
    const run = (values) => finish(tree(values));
    if (options.dice !== true) return { run };
    return {
      run,
      roll: (values, roller = rollDie) => {
        session = { roller, dice: [], capped: false };
        try {
          const total = finish(tree(values));
          return { total, dice: session.dice, capped: session.capped };
        } finally {
          session = null;
        }
      },
    };
  } catch (err) {
    return { error: err.message };
  }
}

/** Nomes citados numa conta (já simplificados, sem funções). Serve para achar ciclos entre campos. */
export function formulaNames(text) {
  let tokens;
  try {
    tokens = tokenize(String(text ?? ""));
  } catch {
    return [];
  }
  const found = new Set();
  tokens.forEach((token, i) => {
    if (!token.name || tokens[i + 1]?.op === "(") return;
    const name = plain(token.name);
    if (DIE_NAME.test(name)) return;
    const prefix = name.match(DICE_SUFFIX)?.[1];
    found.add(prefix || name);
  });
  return [...found];
}

/** Separa "FORd8" em { name: "for", sides: 8 } quando o que sobra antes do d é um nome conhecido. */
export function splitNameDice(name, known) {
  const m = plain(name).match(DICE_SUFFIX);
  return m && known.has(m[1]) ? { name: m[1], sides: Number(m[2]) } : null;
}
