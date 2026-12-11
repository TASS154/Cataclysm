/**
 * Sistemas criados pela tela. No banco ficam só dados (texto, números e contas);
 * aqui eles viram um pacote igual aos de src/systems/<id>/.
 */
import { DEFAULT_COINS, DEFAULT_EQUIPMENT_SLOTS, DEFAULT_INFO_FIELDS } from "./defaults.js";
import { compileFormula, formulaNames, FUNCTIONS, plain } from "./formula.js";
import { createEngine } from "./engine.js";
import { dieSides, parseFormula } from "../utils/dice.js";

export const BAR_COLORS = [
  { value: "bar-red", label: "Vermelha" },
  { value: "bar-blue", label: "Azul" },
  { value: "bar-orange", label: "Laranja" },
  { value: "bar-purple", label: "Roxa" },
  { value: "bar-yellow", label: "Amarela" },
  { value: "bar-cyan", label: "Ciano" },
];
export const HP_DICE = [4, 6, 8, 10, 12, 20];
export const D20_MODIFIER = "(VALOR - 10) / 2";
/** Prefixo dos campos da ficha com o ajuste do jogador num valor calculado. */
const ADJUST_PREFIX = "ajuste_";

const SIGLA = /^[a-zà-ú_][a-zà-ú_0-9]*$/i;
const LOOKS_LIKE_DICE = /^d\d+$/i;
const TEST_DICE = /^(\d*)d(\d+)$/i;
const RESERVED = ["nivel", "valor", "mod", "puro", ...Object.keys(FUNCTIONS)];
const COLOR = /^#[0-9a-f]{6}$/i;

/** Um item novo de cada lista. Também diz quais campos existem e de que tipo são. */
export const ITEMS = {
  attributes: { key: "", label: "", initial: 0, core: true },
  skills: { key: "", label: "", attribute: "" },
  resources: {
    key: "",
    label: "",
    color: "bar-blue",
    max: "10",
    rest: true,
    editable: true,
    regen: "",
    levelGain: "",
    round: { max: "baixo", regen: "baixo", levelGain: "baixo" },
    lock: {
      on: false,
      onZero: "",
      regenWhileLocked: true,
      restUnlocks: true,
      unlock: { type: "valor", amount: "MAX / 2" },
      round: { onZero: "baixo", amount: "baixo" },
    },
  },
  derived: { key: "", label: "", formula: "", adjust: false, round: "baixo" },
  abilityTypes: { key: "", label: "", resource: "", fields: "" },
  infoFields: { key: "", label: "", placeholder: "", type: "texto", options: [""] },
  coins: { key: "", label: "" },
  equipmentSlots: { key: "", label: "" },
  criticals: { value: 20, title: "", detail: "" },
  conditions: { key: "", label: "", icon: "" },
  rules: { title: "", text: "" },
  lore: { title: "", text: "" },
  formulas: { key: "", label: "", formula: "", round: "baixo" },
  choiceRules: { key: "", field: "", value: "", bonuses: [{ target: "atributo", key: "", formula: "", round: "baixo" }] },
  rolls: { key: "", label: "", formula: "", round: "baixo", targets: [{ bar: "", op: "somar" }] },
};
/** Valores aceitos nos campos de escolha fechada, pelo caminho do campo. O primeiro de cada lista é o padrão. */
const ROUNDINGS = ["baixo", "cima", "proximo"];
const ENUMS = {
  "choiceRules.bonuses.target": ["atributo", "teste", "pericia", "barraMax", "calculado"],
  "rolls.targets.op": ["somar", "subtrair"],
  "infoFields.type": ["texto", "lista"],
  "resources.lock.unlock.type": ["valor", "rodadas", "turnos", "nivel", "manual"],
};
const isRounding = (path) => /(^|\.)round(\.|$)|^rounds\./.test(path);
/** Em que lista cada tipo de alvo de um bônus por escolha procura sua chave. */
const BONUS_LIST = { atributo: "attributes", teste: "attributes", pericia: "skills", barraMax: "resources", calculado: "derived" };
export const LIMITS = {
  attributes: 20,
  skills: 60,
  resources: 10,
  derived: 20,
  abilityTypes: 10,
  infoFields: 20,
  coins: 6,
  equipmentSlots: 15,
  criticals: 20,
  conditions: 40,
  rules: 60,
  lore: 60,
  formulas: 40,
  choiceRules: 60,
  rolls: 20,
};
/** Limites das listas dentro de um item, pelo caminho (os mesmos do editor). */
export const SUBLIST_LIMITS = { "choiceRules.bonuses": 20, "rolls.targets": 10, "infoFields.options": 100 };
/** Chaves que a ficha já usa para outra coisa (characterInfo) ou que o JavaScript reserva. */
const TAKEN_KEYS = ["dominantField", "initialStat", "constructor"];
const NEW_KEY_FALLBACK = {
  attributes: "atributo",
  skills: "pericia",
  resources: "barra",
  derived: "valor",
  abilityTypes: "tipo",
  infoFields: "campo",
  coins: "moeda",
  equipmentSlots: "espaco",
  conditions: "condicao",
  formulas: "formula",
  choiceRules: "regra",
  rolls: "rolagem",
};

const BLANK = {
  name: "",
  description: "",
  accent: "#0f9f8f",
  accent2: "#2f7fd6",
  startLevel: 1,
  test: "1d20",
  rollUnder: false,
  modifier: "",
  initiative: "1d20",
  fieldDiscount: "30",
  rounds: { initiative: "baixo", modifier: "baixo", fieldDiscount: "baixo" },
  terms: "",
  levelUp: { points: 1, auto: 0, die: 0, hpAttribute: "" },
  focus: { inspiration: "", max: 3, certainty: "", certaintyValue: 19 },
  special: { name: "", multiple: 7, detail: "", recover: false },
  attributes: [],
  skills: [],
  resources: [{ key: "hp", label: "Vida", color: "bar-red", max: "10" }],
  derived: [],
  abilityTypes: [{ key: "habilidade", label: "Habilidades" }],
  infoFields: DEFAULT_INFO_FIELDS,
  coins: DEFAULT_COINS,
  equipmentSlots: DEFAULT_EQUIPMENT_SLOTS,
  criticals: [],
  conditions: [],
  rules: [],
  lore: [],
  formulas: [],
  choiceRules: [],
  rolls: [],
};

const attrs = (initial, ...labels) => labels.map((label) => ({ key: plain(label), label, initial, core: true }));
const skills = (pairs) => pairs.map(([label, attribute = ""]) => ({ key: plain(label).replace(/[^a-z0-9]+/g, ""), label, attribute }));

export const TEMPLATES = [
  {
    id: "simples",
    name: "Simples",
    hint: "Três atributos e uma barra de vida. O valor do atributo soma no d20.",
    data: {
      initiative: "1d20+AGI",
      attributes: attrs(0, "COR", "AGI", "MEN"),
      resources: [{ key: "hp", label: "Vida", color: "bar-red", max: "10 + COR * 2 + NIVEL * 5" }],
      derived: [{ key: "defesa", label: "Defesa", formula: "10 + AGI", adjust: true }],
    },
  },
  {
    id: "d20",
    name: "Estilo d20",
    hint: "Seis atributos que começam em 10 e somam (valor − 10) ÷ 2, com perícias e vida por nível.",
    data: {
      modifier: D20_MODIFIER,
      initiative: "1d20+DES",
      attributes: attrs(10, "FOR", "DES", "CON", "INT", "SAB", "CAR"),
      skills: skills([["Atletismo", "for"], ["Acrobacia", "des"], ["Furtividade", "des"], ["Investigação", "int"], ["Percepção", "sab"], ["Persuasão", "car"]]),
      resources: [
        { key: "hp", label: "PV", color: "bar-red", max: "8 + mod(CON)", levelGain: "1d8 + mod(CON)" },
        { key: "mana", label: "Mana", color: "bar-blue", max: "NIVEL * 4 + mod(INT)" },
      ],
      derived: [
        { key: "ca", label: "Classe de Armadura", formula: "10 + mod(DES)", adjust: true },
        { key: "proficiencia", label: "Proficiência", formula: "2 + (NIVEL - 1) / 4" },
      ],
      abilityTypes: [
        { key: "habilidade", label: "Habilidades" },
        { key: "magia", label: "Magias", resource: "mana" },
      ],
      levelUp: { points: 0 },
      focus: { inspiration: "Inspiração", max: 1 },
      criticals: [
        { value: 1, title: "Falha crítica", detail: "" },
        { value: 20, title: "Acerto crítico", detail: "Role os dados de dano duas vezes." },
      ],
    },
  },
  {
    id: "percentual",
    name: "Percentual (d100)",
    hint: "Role 1d100 e tire igual ou menos que o atributo ou a perícia. Com sanidade, sem níveis.",
    data: {
      test: "1d100",
      rollUnder: true,
      initiative: "DES",
      attributes: attrs(50, "FOR", "CON", "DES", "INT", "POD").map((a) => ({ ...a, core: false })),
      skills: skills([["Encontrar"], ["Escutar"], ["Furtividade"], ["Lutar"], ["Atirar"], ["Primeiros socorros"], ["Ocultismo"], ["Persuasão"]]),
      resources: [
        { key: "hp", label: "Vida", color: "bar-red", max: "CON / 5" },
        { key: "sanidade", label: "Sanidade", color: "bar-purple", max: "POD", rest: false },
      ],
      levelUp: { points: 0 },
      criticals: [
        { value: 1, title: "Sucesso extremo", detail: "" },
        { value: 100, title: "Desastre", detail: "" },
      ],
    },
  },
  { id: "vazio", name: "Em branco", hint: "Só a barra de vida. Você preenche o resto.", data: { levelUp: { points: 0 } } },
];

/** Deixa `value` com o mesmo tipo do exemplo. Um número em branco, no meio da digitação, continua em branco. */
function like(example, value) {
  if (value === undefined || value === null) return example;
  if (typeof example === "boolean") return !!value;
  if (typeof example === "number") return value === "" || !Number.isFinite(Number(value)) ? "" : Number(value);
  return typeof value === "object" ? example : String(value);
}

/**
 * Dá ao valor a forma do modelo, em qualquer profundidade: um objeto é completado campo a campo,
 * `[modelo]` é uma lista de itens com aquele modelo e `[""]` é uma lista de textos (sem os vazios).
 */
function shapeDeep(example, value, path = "") {
  if (Array.isArray(example)) {
    const list = (Array.isArray(value) ? value : []).slice(0, SUBLIST_LIMITS[path] ?? Infinity);
    if (typeof example[0] === "string") {
      return list.filter((t) => typeof t === "string" || typeof t === "number").map(String).filter((t) => t.trim());
    }
    return list.filter((x) => x && typeof x === "object" && !Array.isArray(x)).map((x) => shapeDeep(example[0], x, path));
  }
  if (example && typeof example === "object") {
    const source = value && typeof value === "object" && !Array.isArray(value) ? value : {};
    return Object.fromEntries(Object.entries(example).map(([k, v]) => [k, shapeDeep(v, source[k], path ? `${path}.${k}` : k)]));
  }
  const result = like(example, value);
  const allowed = isRounding(path) ? ROUNDINGS : ENUMS[path];
  return allowed && !allowed.includes(result) ? example : result;
}

/** Formato antigo: a trava era só ligada ou desligada. */
const upgradeLock = (item) =>
  typeof item.lock === "boolean" ? { ...item, lock: { ...ITEMS.resources.lock, on: item.lock } } : item;

/** Completa o que faltar e descarta o que não for do formato, venha do banco ou de um arquivo. */
export function fillSystem(data = {}) {
  const out = {};
  for (const [key, example] of Object.entries(BLANK)) {
    if (ITEMS[key]) {
      const list = Array.isArray(data[key]) ? data[key] : example;
      const items = list.filter((x) => x && typeof x === "object");
      out[key] = items.map((x) => shapeDeep(ITEMS[key], key === "resources" ? upgradeLock(x) : x, key));
    } else if (typeof example === "object") out[key] = shapeDeep(example, data[key], key);
    else out[key] = like(example, data[key]);
  }
  if (!out.resources.some((r) => r.key === "hp")) out.resources.unshift(shapeDeep(ITEMS.resources, BLANK.resources[0], "resources"));
  if (!out.abilityTypes.length) out.abilityTypes = [shapeDeep(ITEMS.abilityTypes, BLANK.abilityTypes[0], "abilityTypes")];
  if (!COLOR.test(out.accent)) out.accent = BLANK.accent;
  if (!COLOR.test(out.accent2)) out.accent2 = BLANK.accent2;
  for (const key of ["id", "ownerUsername", "updatedAt"]) if (data[key] !== undefined) out[key] = data[key];
  return out;
}

/**
 * Chave de um item novo. Depois de criada ela não muda, mesmo que o nome mude:
 * é por ela que os valores ficam salvos nas fichas.
 */
export function newKey(label, taken, fallback) {
  const slug = plain(label).replace(/[^a-z0-9]+/g, "");
  const base = /^[a-z]/.test(slug) ? slug : fallback + slug;
  const used = new Set([...taken, "hp", "constructor"]);
  let key = base;
  for (let n = 2; used.has(key); n++) key = `${base}${n}`;
  return key;
}

/** Dá chave aos itens que não têm uma própria (novos, repetidos ou com caracteres que o banco não aceita). */
export function withKeys(data) {
  const next = { ...data };
  for (const [list, fallback] of Object.entries(NEW_KEY_FALLBACK)) {
    const valid = next[list].map(
      (x, i) => /^[a-z][a-z0-9]*$/i.test(x.key) && !TAKEN_KEYS.includes(x.key) && next[list].findIndex((y) => y.key === x.key) === i
    );
    const taken = next[list].filter((_, i) => valid[i]).map((x) => x.key);
    next[list] = next[list].map((item, i) => {
      if (valid[i]) return item;
      const key = newKey(item.label ?? "", taken, fallback);
      taken.push(key);
      return { ...item, key };
    });
  }
  return next;
}

/** Pronto para salvar: com chaves, e sem citar barra ou atributo que foi removido. */
export function finishSystem(data) {
  const keyed = withKeys(data);
  const has = (list, key) => (keyed[list].some((x) => x.key === key) ? key : "");
  return {
    ...keyed,
    skills: keyed.skills.map((s) => ({ ...s, attribute: has("attributes", s.attribute) })),
    abilityTypes: keyed.abilityTypes.map((t) => ({ ...t, resource: has("resources", t.resource) })),
    levelUp: { ...keyed.levelUp, hpAttribute: has("attributes", keyed.levelUp.hpAttribute) },
    choiceRules: keyed.choiceRules.map((r) => ({
      ...r,
      field: has("infoFields", r.field),
      bonuses: r.bonuses.map((b) => ({ ...b, key: has(BONUS_LIST[b.target], b.key) })),
    })),
    rolls: keyed.rolls.map((r) => ({ ...r, targets: r.targets.map((t) => ({ ...t, bar: has("resources", t.bar) })) })),
  };
}

/**
 * As contas do sistema: nomes aceitos (NIVEL, atributos e fórmulas salvas) e o compilador, que já traz `mod`.
 * `extraNames` libera nomes só em certos campos, como MAX nas travas.
 */
export function formulaScope(data) {
  const modifier = data.modifier.trim() ? compileFormula(data.modifier, ["VALOR"], {}, { round: data.rounds?.modifier }) : null;
  const mod = (value) => (modifier?.run ? modifier.run({ valor: value }) : value);
  const names = ["NIVEL", ...data.attributes.map((a) => a.label), ...(data.formulas || []).map((f) => f.label)];
  const compile = (text, { round, dice, extraNames = [] } = {}) =>
    compileFormula(text, [...names, ...extraNames], { mod }, { round, dice });
  return { names, modifier, mod, compile };
}

/** Valores da ficha inicial: nível, atributos e fórmulas salvas, para conferir contas que dependem deles. */
function startValues(data, scope) {
  const values = { nivel: Math.max(1, Number(data.startLevel) || 1) };
  data.attributes.forEach((a) => {
    values[plain(a.label)] = Number(a.initial) || 0;
  });
  const saved = new Map(data.formulas.map((f) => [plain(f.label), f]));
  const state = new Set();
  const resolve = (name) => {
    if (state.has(name)) return;
    state.add(name);
    const f = saved.get(name);
    formulaNames(f.formula).forEach((dep) => saved.has(dep) && resolve(dep));
    values[name] = scope.compile(f.formula, { round: f.round }).run?.(values) ?? 0;
  };
  saved.forEach((_, name) => resolve(name));
  return values;
}

/** Valores de uma barra com a ficha inicial: `{ onZero, amount }` (null se a conta estiver vazia ou falhar). */
function lockNumbers(r, scope, values) {
  const max = scope.compile(r.max, { round: r.round.max }).run?.(values) ?? 0;
  const withMax = { ...values, max };
  const run = (text, round) => (text.trim() ? scope.compile(text, { round, extraNames: ["MAX"] }).run?.(withMax) ?? null : null);
  return { onZero: run(r.lock.onZero, r.lock.round.onZero), amount: run(r.lock.unlock.amount, r.lock.round.amount) };
}

const TARGET_NAME = { atributo: "o atributo", teste: "o atributo", pericia: "a perícia", barraMax: "a barra", calculado: "o valor calculado" };

/** Fórmulas salvas que se usam em ciclo (A usa B e B usa A), achadas por busca em profundidade. */
function findCycles(saved) {
  const found = [];
  const state = new Map();
  const visit = (name) => {
    state.set(name, "busy");
    for (const dep of formulaNames(saved.get(name).formula)) {
      if (!saved.has(dep)) continue;
      const [from, to] = [saved.get(name).label.trim(), saved.get(dep).label.trim()];
      if (state.get(dep) === "busy") {
        found.push(dep === name ? `"${from}" se usa em ciclo.` : `"${to}" e "${from}" se usam em ciclo.`);
      } else if (!state.has(dep)) visit(dep);
    }
    state.set(name, "done");
  };
  saved.forEach((_, name) => state.has(name) || visit(name));
  return found;
}

const splitList = (text) => [...new Set(text.split(",").map((t) => t.trim()).filter(Boolean))];

/** Problemas que impedem salvar, na ordem da tela: `[{ tab, text }]`, com a aba do editor em que cada um está. */
export function validateSystem(input) {
  const data = fillSystem(input);
  const errors = [];
  let tab = "basico";
  const add = (where, message) => errors.push({ tab, text: `${where}: ${message}` });
  const hasKey = (list, key) => !!key && data[list].some((x) => x.key === key);
  const named = (list, where, field = "label") => {
    if (data[list].some((x) => !x[field].trim())) add(where, "há um item sem nome.");
  };
  if (!data.name.trim()) add("Nome", "escreva o nome do sistema.");

  const [, count, sides] = TEST_DICE.exec(data.test.trim()) || [];
  const dice = { count: Number(count || 1), sides: Number(sides) };
  const testOk = dice.count >= 1 && dice.count <= 10 && Object.values(dieSides).includes(dice.sides);
  if (!testOk) add("Dado dos testes", "use de 1 a 10 dados iguais, como 1d20, 2d6 ou 1d100.");

  const seen = new Set();
  const siglas = new Set();
  const checkSigla = (label, where) => {
    const text = label.trim();
    const id = plain(text);
    if (!SIGLA.test(text)) add(where, `"${text || "sem sigla"}" precisa ser uma sigla sem espaços, como FOR.`);
    else if (RESERVED.includes(id) || LOOKS_LIKE_DICE.test(id)) add(where, `"${text}" já tem outro uso nas contas. Escolha outra sigla.`);
    else if (siglas.has(id)) add(where, `"${text}" está repetido.`);
    siglas.add(id);
    return id;
  };
  for (const a of data.attributes) seen.add(checkSigla(a.label, "Atributos"));

  const scope = formulaScope(data);
  const { modifier, compile } = scope;
  if (modifier?.error) add("Quanto o atributo soma", modifier.error);
  const saved = new Map();
  for (const f of data.formulas) {
    saved.set(checkSigla(f.label, "Fórmulas salvas"), f);
    const result = compile(f.formula, { round: f.round });
    if (result.error) add(`Fórmula ${f.label || "sem nome"}`, result.error);
  }
  findCycles(saved).forEach((text) => add("Fórmulas salvas", text));
  const initiative = parseFormula(data.initiative, (name) => (seen.has(plain(name)) ? 0 : null));
  if (initiative.error) add("Iniciativa", initiative.error);
  named("skills", "Perícias");
  named("formulas", "Fórmulas salvas");

  tab = "ficha";
  named("resources", "Barras");
  const values = startValues(data, scope);
  const checkLock = (r, name) => {
    if (!r.lock.on) return;
    const accepted = { extraNames: ["MAX"] };
    if (r.lock.onZero.trim()) {
      const onZero = compile(r.lock.onZero, { ...accepted, round: r.lock.round.onZero });
      if (onZero.error) add(`Valor ao zerar de ${name}`, onZero.error);
    }
    const { type, amount } = r.lock.unlock;
    if (type === "manual") return;
    const result = compile(amount, { ...accepted, round: r.lock.round.amount });
    if (result.error) return add(`Destrave de ${name}`, result.error);
    if (type !== "valor" && !(lockNumbers(r, scope, values).amount >= 1)) {
      add(`Destrave de ${name}`, "a quantidade precisa dar ao menos 1 com a ficha inicial.");
    }
  };
  for (const r of data.resources) {
    const name = r.label || "barra sem nome";
    const max = compile(r.max, { round: r.round.max });
    if (max.error) add(`Máximo de ${name}`, max.error);
    const regen = r.regen.trim() ? compile(r.regen, { round: r.round.regen }) : {};
    if (regen.error) add(`Recuperação de ${name}`, regen.error);
    const gain = r.levelGain.trim() ? compile(r.levelGain, { round: r.round.levelGain, dice: true }) : {};
    if (gain.error) add(`Ganho por nível de ${name}`, gain.error);
    checkLock(r, name);
  }
  named("derived", "Valores calculados");
  for (const d of data.derived) {
    const value = compile(d.formula, { round: d.round });
    if (value.error) add(`Valor ${d.label || "sem nome"}`, value.error);
  }
  named("rolls", "Rolagens");
  data.rolls.forEach((r, i) => {
    const where = `Rolagem ${r.label.trim() || i + 1}`;
    const result = compile(r.formula, { round: r.round, dice: true });
    if (result.error) add(where, result.error);
    for (const t of r.targets) {
      if (!t.bar) add(where, "escolha a barra.");
      else if (!hasKey("resources", t.bar)) add(where, `a barra "${t.bar}" não existe.`);
    }
  });
  named("abilityTypes", "Tipos de habilidade");
  if (data.abilityTypes.some((t) => t.fields.trim())) {
    const discount = compileFormula(data.fieldDiscount, ["NIVEL"], {}, { round: data.rounds.fieldDiscount });
    if (discount.error) add("Desconto do campo dominado", discount.error);
  }
  named("infoFields", "Dados do personagem");
  named("coins", "Moedas");
  named("equipmentSlots", "Equipamento");

  tab = "jogo";
  if (data.levelUp.points > 0 && !data.attributes.some((a) => a.core)) {
    add("Subir de nível", "para distribuir pontos, marque ao menos um atributo como “recebe pontos de nível”.");
  }
  if (data.focus.certainty.trim()) {
    if (!data.focus.inspiration.trim()) add("Pontos de sorte", "o resultado garantido é trocado por pontos de vantagem: dê um nome a eles também.");
    if (testOk && dice.count > 1) add("Pontos de sorte", "o resultado garantido só funciona com um dado de teste.");
    else if (testOk && !(data.focus.certaintyValue >= 1 && data.focus.certaintyValue <= dice.sides)) {
      add("Pontos de sorte", `o resultado garantido vai de 1 a ${dice.sides}.`);
    }
  }
  named("criticals", "Resultados especiais", "title");
  if (new Set(data.criticals.map((c) => c.value)).size < data.criticals.length) add("Resultados especiais", "há um número repetido.");
  if (data.special.name.trim() && !(data.special.multiple >= 2)) add("Regra do múltiplo", "use um número a partir de 2.");
  named("conditions", "Condições");
  data.choiceRules.forEach((rule, i) => {
    // Um item apagado deixa a chave em branco: a mensagem diz a posição, não um nome vazio.
    const where = `Bônus por escolha ${i + 1}`;
    if (!rule.field) add(where, "escolha o campo.");
    else if (!hasKey("infoFields", rule.field)) add(where, `o campo "${rule.field}" não existe nos dados do personagem.`);
    rule.bonuses.forEach((b, j) => {
      const bonus = rule.bonuses.length > 1 ? `${where}, bônus ${j + 1}` : where;
      if (!b.key) add(bonus, `escolha ${TARGET_NAME[b.target]}.`);
      else if (!hasKey(BONUS_LIST[b.target], b.key)) add(bonus, `${TARGET_NAME[b.target]} "${b.key}" não existe.`);
      const result = compile(b.formula, { round: b.round });
      if (result.error) add(bonus, result.error);
    });
  });

  tab = "textos";
  named("rules", "Regras", "title");
  named("lore", "Lore", "title");
  for (const [list, max] of Object.entries(LIMITS)) {
    if (data[list].length > max) add("Limite", `no máximo ${max} itens numa das listas (há ${data[list].length}).`);
  }
  return errors;
}

/** Avisos que não impedem salvar: `[{ tab, text }]`, como em validateSystem. */
export function systemWarnings(input) {
  const data = fillSystem(input);
  const warnings = [];
  const scope = formulaScope(data);
  const siglas = [...data.attributes.map((a) => ["Atributos", a.label]), ...data.formulas.map((f) => ["Fórmulas salvas", f.label])];
  const names = new Set(siglas.map(([, label]) => plain(label.trim())));
  for (const [where, label] of siglas) {
    const prefix = plain(label.trim()).match(/^(.+)d\d*$/)?.[1];
    if (prefix && names.has(prefix)) {
      const other = prefix.toUpperCase();
      warnings.push({ tab: "basico", text: `${where}: "${label.trim()}" pode ser lido como ${other} mais um dado (${other}d). Prefira outra sigla.` });
    }
  }
  const values = startValues(data, scope);
  for (const r of data.resources) {
    if (!r.lock.on) continue;
    const name = r.label || "barra sem nome";
    const { onZero, amount } = lockNumbers(r, scope, values);
    const { type } = r.lock.unlock;
    if (type === "valor" && onZero !== null && amount !== null && onZero >= amount) {
      warnings.push({ tab: "ficha", text: `Barra ${name}: ao travar ela vai a ${onZero}, que já alcança o valor de destrave (${amount}); destrava na primeira mudança.` });
    }
    const heals = data.rolls.some((roll) => roll.targets.some((t) => t.bar === r.key && t.op === "somar"));
    if (type === "valor" && !r.lock.regenWhileLocked && !heals) {
      warnings.push({ tab: "ficha", text: `Barra ${name}: nada a recupera enquanto travada, então só o mestre destrava.` });
    }
  }
  return warnings;
}

const sections = (list) =>
  list.map((s, i) => ({ id: `s${i}`, title: s.title, content: s.text.split(/\n+/).filter((line) => line.trim()) }));

/** Dados do banco → pacote de sistema. Uma conta inválida vale 0, sem derrubar o app. */
export function buildPack(input) {
  const data = fillSystem(input);
  const { modifier, mod, compile } = formulaScope(data);
  const engine = createEngine(data);
  const compiled = (text, round) => compile(text, { round }).run || (() => 0);
  const attributes = data.attributes.map((a) => ({ key: a.key, label: a.label.trim(), core: a.core, initial: Number(a.initial) || 0 }));
  const initial = Object.fromEntries(attributes.map((a) => [a.key, a.initial]));
  const baseStats = (sheet) => Object.fromEntries(attributes.map((a) => [a.key, Number(sheet?.stats?.[a.key] ?? initial[a.key]) || 0]));
  /** Atributos que as contas de bônus enxergam: base + modos ativos, sem os bônus de regras. */
  const bonusStats = (sheet) => {
    const stats = baseStats(sheet);
    (sheet?.modes || []).filter((m) => m.active).forEach((m) => {
      Object.entries(m.modifiers || {}).forEach(([k, v]) => {
        if (k in stats) stats[k] += Number(v) || 0;
      });
    });
    return stats;
  };
  /** Conta feita com os atributos de uma ficha mais os bônus de atributo das regras, sem os modos ativos. */
  const onSheet = (run) => (sheet) => {
    const base = baseStats(sheet);
    const extra = engine.sumBonuses(engine.bonuses(sheet, bonusStats(sheet)), "atributo");
    const stats = Object.fromEntries(attributes.map((a) => [a.key, base[a.key] + (extra[a.key] || 0)]));
    return Math.max(0, run(engine.values(sheet, stats)));
  };

  const startLevel = Math.max(1, Number(data.startLevel) || 1);
  const bars = {};
  const resources = data.resources.map((r) => {
    const maxKey = `max${r.key[0]?.toUpperCase()}${r.key.slice(1)}`;
    const defaultMax = onSheet(compiled(r.max, r.round.max));
    bars[r.key] = defaultMax({ level: startLevel, stats: initial });
    // Com dado de vida, o máximo inicial é gravado e cresce a cada nível. Sem ele, segue a conta.
    if (r.key === "hp" && data.levelUp.die) bars[maxKey] = bars.hp;
    return {
      key: r.key,
      label: r.label,
      color: r.color,
      maxKey,
      defaultMax,
      maxEditable: r.editable,
      restOnRest: r.rest,
      ...(r.lock.on ? { overheat: r.key, lock: r.lock } : {}),
      ...(r.levelGain.trim() ? { levelGain: r.levelGain.trim(), levelGainRound: r.round.levelGain } : {}),
      ...(r.regen.trim() ? { turnRegen: onSheet(compiled(r.regen, r.round.regen)) } : {}),
    };
  });

  const discount = compileFormula(data.fieldDiscount, ["NIVEL"], {}, { round: data.rounds.fieldDiscount }).run || (() => 0);
  const { name: specialName, multiple, detail, recover } = data.special;
  return {
    id: data.id,
    custom: true,
    name: data.name,
    description: data.description,
    theme: { accent: data.accent, accent2: data.accent2 },
    dice: {
      test: data.test.trim(),
      rollUnder: data.rollUnder,
      initiative: data.initiative,
      criticals: Object.fromEntries(data.criticals.map((c) => [c.value, { title: c.title, detail: c.detail }])),
      special:
        specialName.trim() && multiple >= 2
          ? { name: specialName, detail, recover, test: (total) => total !== 0 && total % multiple === 0 }
          : null,
    },
    conditions: data.conditions.map((c) => ({ id: c.key, label: c.label, icon: c.icon || "●" })),
    rules: { sections: sections(data.rules), highlightPatterns: splitList(data.terms).map((pattern) => ({ pattern, type: "term" })) },
    lore: { sections: sections(data.lore) },
    sheet: {
      attributes,
      resources,
      skills: data.skills.map((s) => ({ key: s.key, label: s.label, attribute: s.attribute || null })),
      derived: data.derived.map((d) => {
        const run = compiled(d.formula, d.round);
        const modKey = d.adjust ? `${ADJUST_PREFIX}${d.key}` : undefined;
        return {
          key: d.key,
          label: d.label,
          modKey,
          modLabel: "Ajuste",
          compute: (sheet, stat) => {
            const stats = Object.fromEntries(attributes.map((a) => [a.key, stat(a.key)]));
            const bonus = engine.sumBonuses(engine.bonuses(sheet, bonusStats(sheet)), "calculado")[d.key] || 0;
            return run(engine.values(sheet, stats)) + bonus + (modKey ? Number(sheet[modKey]) || 0 : 0);
          },
          explain: () => d.formula,
        };
      }),
      rollValue: modifier ? mod : null,
      bonuses: (sheet, base) => engine.bonuses(sheet, base),
      engine,
      rolls: data.rolls,
      abilityTypes: data.abilityTypes.map((t) => ({
        value: t.key,
        label: t.label,
        resource: t.resource || null,
        ...(t.fields.trim() ? { fields: splitList(t.fields).map((label) => ({ value: plain(label), label })) } : {}),
      })),
      fieldDiscount: (level) => Math.min(100, Math.max(0, discount({ nivel: level }))),
      infoFields: data.infoFields,
      coins: data.coins,
      equipmentSlots: data.equipmentSlots,
      focus: {
        inspiration: data.focus.inspiration.trim(),
        max: Math.max(1, Number(data.focus.max) || 1),
        certainty: data.focus.certainty.trim(),
        certaintyValue: Number(data.focus.certaintyValue) || 1,
      },
      levelUp: {
        points: Math.max(0, Number(data.levelUp.points) || 0),
        auto: Math.max(0, Number(data.levelUp.auto) || 0),
        die: Number(data.levelUp.die) || 0,
        hpAttribute: data.levelUp.hpAttribute || null,
      },
      newSheet: { level: startLevel, bars },
    },
  };
}
