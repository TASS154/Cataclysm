/**
 * Sistemas criados pela tela. No banco ficam só dados (texto, números e contas);
 * aqui eles viram um pacote igual aos de src/systems/<id>/.
 */
import { compileFormula, FUNCTIONS, plain } from "./formula.js";
import { parseFormula } from "../utils/dice.js";

export const BAR_COLORS = [
  { value: "bar-red", label: "Vermelha" },
  { value: "bar-blue", label: "Azul" },
  { value: "bar-orange", label: "Laranja" },
  { value: "bar-purple", label: "Roxa" },
  { value: "bar-yellow", label: "Amarela" },
  { value: "bar-cyan", label: "Ciano" },
];
export const CRITICAL_NUMBERS = [1, 2, 19, 20];
export const HP_DICE = [4, 6, 8, 10, 12, 20];
export const D20_MODIFIER = "(VALOR - 10) / 2";
export const LIMITS = { attributes: 20, resources: 10, derived: 20, abilityTypes: 10, conditions: 40, rules: 60 };

const SIGLA = /^[a-zà-ú_][a-zà-ú_0-9]*$/i;
const LOOKS_LIKE_DICE = /^d\d+$/i;
const RESERVED = ["nivel", "valor", "mod", "puro", ...Object.keys(FUNCTIONS)];
const COLOR = /^#[0-9a-f]{6}$/i;

const BLANK = {
  name: "",
  description: "",
  accent: "#0f9f8f",
  accent2: "#2f7fd6",
  startLevel: 1,
  modifier: "",
  initiative: "1d20",
  attributes: [],
  resources: [{ key: "hp", label: "Vida", color: "bar-red", max: "10", rest: true }],
  derived: [],
  abilityTypes: [{ key: "habilidade", label: "Habilidades", resource: "" }],
  levelUp: { points: 1, auto: false, die: 0, hpAttribute: "" },
  criticals: {},
  conditions: [],
  rules: [],
};

const attrs = (initial, ...labels) => labels.map((label) => ({ key: plain(label), label, initial, core: true }));

export const TEMPLATES = [
  {
    id: "simples",
    name: "Simples",
    hint: "Três atributos, uma barra de vida. O valor do atributo soma no dado.",
    data: {
      initiative: "1d20+AGI",
      attributes: attrs(0, "COR", "AGI", "MEN"),
      resources: [{ key: "hp", label: "Vida", color: "bar-red", max: "10 + COR * 2 + NIVEL * 5", rest: true }],
      derived: [{ key: "defesa", label: "Defesa", formula: "10 + AGI" }],
    },
  },
  {
    id: "d20",
    name: "Estilo d20",
    hint: "Seis atributos que começam em 10 e somam (valor − 10) ÷ 2, com dado de vida.",
    data: {
      modifier: D20_MODIFIER,
      initiative: "1d20+DES",
      attributes: attrs(10, "FOR", "DES", "CON", "INT", "SAB", "CAR"),
      resources: [
        { key: "hp", label: "PV", color: "bar-red", max: "8 + mod(CON)", rest: true },
        { key: "mana", label: "Mana", color: "bar-blue", max: "NIVEL * 4 + mod(INT)", rest: true },
      ],
      derived: [
        { key: "ca", label: "Classe de Armadura", formula: "10 + mod(DES)" },
        { key: "proficiencia", label: "Proficiência", formula: "2 + (NIVEL - 1) / 4" },
      ],
      abilityTypes: [
        { key: "habilidade", label: "Habilidades", resource: "" },
        { key: "magia", label: "Magias", resource: "mana" },
      ],
      levelUp: { points: 0, auto: false, die: 8, hpAttribute: "" },
    },
  },
  { id: "vazio", name: "Em branco", hint: "Só a barra de vida. Você preenche o resto.", data: { levelUp: { points: 0 } } },
];

const list = (value) => (Array.isArray(value) ? value : []);

/** Completa o que faltar, para dados antigos continuarem abrindo. */
export function fillSystem(data = {}) {
  const filled = { ...BLANK, ...data };
  for (const key of ["attributes", "resources", "derived", "abilityTypes", "conditions", "rules"]) filled[key] = list(filled[key]);
  if (!filled.resources.some((r) => r.key === "hp")) filled.resources = [...BLANK.resources, ...filled.resources];
  if (!filled.abilityTypes.length) filled.abilityTypes = BLANK.abilityTypes;
  filled.levelUp = { ...BLANK.levelUp, ...data.levelUp };
  filled.criticals = { ...data.criticals };
  return JSON.parse(JSON.stringify(filled));
}

/**
 * Chave de um item novo. Depois de criada ela não muda, mesmo que o nome mude:
 * é por ela que os valores ficam salvos nas fichas.
 */
export function newKey(label, taken, fallback) {
  const base = plain(label).replace(/[^a-z0-9]+/g, "") || fallback;
  const used = new Set([...taken, "hp", "__proto__", "constructor"]);
  let key = base;
  for (let n = 2; used.has(key); n++) key = `${base}${n}`;
  return key;
}

function formulaTools(data) {
  const modifier = data.modifier?.trim() ? compileFormula(data.modifier, ["VALOR"]) : null;
  const mod = (value) => (modifier?.run ? modifier.run({ valor: value }) : value);
  const names = ["NIVEL", ...data.attributes.map((a) => a.label)];
  return { modifier, mod, compile: (text) => compileFormula(text, names, { mod }) };
}

/** Problemas que impedem salvar, na ordem da tela. `[]` quando está tudo certo. */
export function validateSystem(input) {
  const data = fillSystem(input);
  const errors = [];
  const add = (where, message) => errors.push(`${where}: ${message}`);
  if (!data.name.trim()) add("Nome", "escreva o nome do sistema.");
  if (!COLOR.test(data.accent) || !COLOR.test(data.accent2)) add("Cores", "escolha as duas cores.");

  const seen = new Set();
  for (const a of data.attributes) {
    const label = a.label.trim();
    const id = plain(label);
    if (!SIGLA.test(label)) add("Atributos", `"${label || "sem sigla"}" precisa ser uma sigla sem espaços, como FOR.`);
    else if (RESERVED.includes(id) || LOOKS_LIKE_DICE.test(id)) add("Atributos", `"${label}" já tem outro uso nas contas. Escolha outra sigla.`);
    else if (seen.has(id)) add("Atributos", `"${label}" está repetido.`);
    seen.add(id);
  }

  const { modifier, compile } = formulaTools(data);
  if (modifier?.error) add("Quanto o atributo soma", modifier.error);
  for (const r of data.resources) {
    if (!r.label.trim()) add("Barras", "há uma barra sem nome.");
    const max = compile(r.max);
    if (max.error) add(`Barra ${r.label || "sem nome"}`, max.error);
  }
  for (const d of data.derived) {
    if (!d.label.trim()) add("Valores calculados", "há um valor sem nome.");
    const value = compile(d.formula);
    if (value.error) add(`Valor ${d.label || "sem nome"}`, value.error);
  }
  if (data.abilityTypes.some((t) => !t.label.trim())) add("Habilidades", "há um tipo sem nome.");
  const initiative = parseFormula(data.initiative, (name) => (seen.has(plain(name)) ? 0 : null));
  if (initiative.error) add("Iniciativa", initiative.error);
  if (data.levelUp.points > 0 && !data.attributes.some((a) => a.core)) {
    add("Subir de nível", "para distribuir pontos, marque ao menos um atributo como “sobe de nível”.");
  }
  if (data.conditions.some((c) => !c.label.trim())) add("Condições", "há uma condição sem nome.");
  if (data.rules.some((r) => !r.title.trim())) add("Regras", "há uma seção sem título.");
  for (const [key, max] of Object.entries(LIMITS)) {
    if (data[key].length > max) add("Limite", `no máximo ${max} itens em cada lista.`);
  }
  return errors;
}

/** Dados do banco → pacote de sistema. Uma conta inválida vale 0, sem derrubar o app. */
export function buildPack(input) {
  const data = fillSystem(input);
  const { modifier, mod, compile } = formulaTools(data);
  const compiled = (text) => compile(text).run || (() => 0);
  const valuesFor = (level, stat) => ({
    nivel: Number(level) || 1,
    ...Object.fromEntries(data.attributes.map((a) => [plain(a.label), stat(a.key)])),
  });

  const attributes = data.attributes.map((a) => ({ key: a.key, label: a.label.trim(), core: !!a.core, initial: Number(a.initial) || 0 }));
  const initial = Object.fromEntries(attributes.map((a) => [a.key, a.initial]));
  const startLevel = Math.max(1, Number(data.startLevel) || 1);
  const bars = {};
  const resources = data.resources.map((r) => {
    const run = compiled(r.max);
    const maxKey = `max${r.key[0].toUpperCase()}${r.key.slice(1)}`;
    const defaultMax = (sheet) =>
      Math.max(0, run(valuesFor(sheet?.level, (key) => Number(sheet?.stats?.[key] ?? initial[key]) || 0)));
    bars[r.key] = defaultMax({ level: startLevel, stats: initial });
    // Com dado de vida, o máximo inicial é gravado e cresce a cada nível. Sem ele, segue a conta.
    if (r.key === "hp" && data.levelUp.die) bars[maxKey] = bars.hp;
    return { key: r.key, label: r.label, color: r.color, maxKey, defaultMax, restOnRest: !!r.rest };
  });

  return {
    id: data.id,
    custom: true,
    name: data.name,
    description: data.description,
    theme: { accent: data.accent, accent2: data.accent2 },
    dice: {
      initiative: data.initiative,
      criticals: Object.fromEntries(Object.entries(data.criticals).filter(([, c]) => c?.title)),
    },
    conditions: data.conditions.map((c) => ({ id: c.key, label: c.label, icon: c.icon || "●" })),
    rules: {
      sections: data.rules.map((r, i) => ({ id: `s${i}`, title: r.title, content: String(r.text || "").split(/\n+/).filter(Boolean) })),
    },
    sheet: {
      attributes,
      resources,
      derived: data.derived.map((d) => {
        const run = compiled(d.formula);
        return { key: d.key, label: d.label, compute: (sheet, stat) => run(valuesFor(sheet.level, stat)), explain: () => d.formula };
      }),
      rollValue: modifier ? mod : null,
      abilityTypes: data.abilityTypes.map((t) => ({ value: t.key, label: t.label, resource: t.resource || null })),
      levelUp: {
        points: Math.max(0, Number(data.levelUp.points) || 0),
        auto: data.levelUp.auto ? 1 : 0,
        die: Number(data.levelUp.die) || 0,
        hpAttribute: data.levelUp.hpAttribute || null,
      },
      newSheet: { level: startLevel, bars },
    },
  };
}
