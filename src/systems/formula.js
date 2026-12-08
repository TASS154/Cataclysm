/**
 * Contas escritas pelo mestre na tela, como "10 + DES" ou "(FOR - 10) / 2".
 * Aceita + - * / ( ), números com vírgula ou ponto, nomes e funções: mod(FOR), min(A; B), max(A; B), piso(A), teto(A).
 * Nada é executado como código: o texto vira uma árvore e só ela é calculada.
 */
const TOKEN = /\s*(?:(\d+(?:[.,]\d+)?)|([a-zà-ú_][a-zà-ú_0-9]*)|([-+*/();×÷−]))/iy;
const SYMBOLS = { "×": "*", "÷": "/", "−": "-" };
const MAX_LENGTH = 200;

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
 * @returns {{ run: (values: Record<string, number>) => number } | { error: string }}
 *   `run` recebe os valores pelo nome simplificado (ver `plain`) e arredonda o resultado para baixo.
 */
export function compileFormula(text, names = [], extra = {}) {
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
      return inner;
    }
    const token = tokens[at++];
    if (!token) throw new Error("A conta está incompleta.");
    if (token.number !== undefined) return () => token.number;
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
      return (v) => fn(...args.map((a) => a(v)));
    }
    if (!known.has(name)) throw new Error(`Não conheço "${token.name}".`);
    return (v) => Number(v[name]) || 0;
  };

  try {
    tokens = tokenize(source);
    const tree = sum();
    if (at < tokens.length) throw new Error(`Falta um sinal antes de "${tokens[at].name ?? tokens[at].number ?? tokens[at].op}".`);
    return {
      run: (values) => {
        const result = tree(values);
        // A folga evita que 0,1 + 0,2 e afins caiam para o inteiro de baixo.
        return Number.isFinite(result) ? Math.floor(result + 1e-9) : 0;
      },
    };
  } catch (err) {
    return { error: err.message };
  }
}
