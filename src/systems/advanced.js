/**
 * Modo avançado do editor de sistemas: a leitura do JSON (com o que seria perdido)
 * e o grafo de "quem afeta quem" do ambiente visual.
 */
import { fillSystem, validateSystem, withKeys } from "./custom.js";
import { formulaNames, plain } from "./formula.js";

const OWN_FIELDS = ["id", "ownerUsername", "updatedAt"];
/** Listas cuja chave fica gravada nas fichas: tirar uma apaga o valor delas. */
const SHEET_KEYS = { attributes: "atributo", skills: "perícia", resources: "barra", infoFields: "campo", coins: "moeda", equipmentSlots: "espaço" };

const isObject = (x) => !!x && typeof x === "object" && !Array.isArray(x);

/** O texto que vai para a caixa de JSON (e para o arquivo): o sistema sem os dados de quem salvou. */
export function systemJson(system) {
  const data = Object.fromEntries(Object.entries(fillSystem(system)).filter(([key]) => !OWN_FIELDS.includes(key)));
  return JSON.stringify({ _meta: { type: "system", version: 1 }, system: data }, null, 2);
}

function parseError(text, err) {
  const at = Number(/position (\d+)/.exec(err.message)?.[1]);
  if (!Number.isFinite(at)) return "O JSON está incompleto ou com um erro de escrita.";
  const lines = text.slice(0, at).split("\n");
  return `Erro de escrita no JSON, na linha ${lines.length}, coluna ${lines[lines.length - 1].length + 1}.`;
}

/** Compara o que foi escrito com o que o app vai guardar: o que não for do formato some calado em `fillSystem`. */
function compare(raw, filled, path, out) {
  if (raw === undefined || raw === null) return;
  if (Array.isArray(raw)) {
    if (!Array.isArray(filled)) return out.push(`${path}: não é uma lista aqui.`);
    // A barra de vida é posta no começo quando o JSON não a traz.
    const offset = path === "resources" && !raw.some((r) => r?.key === "hp") && filled[0]?.key === "hp" ? 1 : 0;
    const kept = filled.slice(offset);
    if (kept.length < raw.length) out.push(`${path}: ${raw.length - kept.length} item(ns) descartado(s) (vazio, no formato errado ou além do limite).`);
    else raw.forEach((item, i) => compare(item, kept[i], `${path}[${i}]`, out));
    return;
  }
  if (isObject(raw)) {
    if (!isObject(filled)) return out.push(`${path}: não aceita um objeto aqui.`);
    for (const [key, value] of Object.entries(raw)) {
      const next = path ? `${path}.${key}` : key;
      if (!Object.hasOwn(filled, key)) out.push(`${next}: campo desconhecido, ignorado.`);
      else compare(value, filled[key], next, out);
    }
    return;
  }
  // `lock: true` é o formato antigo da trava.
  if (typeof raw === "boolean" && isObject(filled) && path.endsWith(".lock")) return;
  const same = typeof filled === "boolean" ? raw === filled : typeof filled === "number" ? Number(raw) === filled : String(raw) === filled;
  if (!same) out.push(`${path}: ${JSON.stringify(raw)} não vale aqui; ficou ${JSON.stringify(filled)}.`);
}

/** Referências e chaves que o salvamento acertaria sem avisar. */
function referenceErrors(data) {
  const errors = [];
  const has = (list, key) => data[list].some((x) => x.key === key);
  const check = (key, list, where) => {
    if (key && !has(list, key)) errors.push({ tab: "ficha", text: `${where}: "${key}" não existe.` });
  };
  data.skills.forEach((s) => check(s.attribute, "attributes", `Perícia ${s.label}`));
  data.abilityTypes.forEach((t) => check(t.resource, "resources", `Tipo ${t.label}`));
  check(data.levelUp.hpAttribute, "attributes", "levelUp.hpAttribute");
  const keyed = withKeys(data);
  for (const [list, items] of Object.entries(keyed)) {
    if (!Array.isArray(items)) continue;
    items.forEach((item, i) => {
      const written = data[list][i]?.key;
      if (written && written !== item.key) {
        errors.push({ tab: "basico", text: `${list}[${i}]: a chave "${written}" é inválida ou repetida (use só letras e números, começando por letra).` });
      }
    });
  }
  return errors;
}

/**
 * Lê o JSON escrito à mão ou por uma IA, sem mudar nada.
 * @param {string} text
 * @param {object} current sistema aberto no editor
 * @returns {{ error: string } | { data: object, ignored: string[], errors: object[], lost: string[] }}
 */
export function jsonReport(text, current) {
  const source = String(text).trim().replace(/^```[a-z]*\s*/i, "").replace(/\s*```$/, "");
  let parsed;
  try {
    parsed = JSON.parse(source);
  } catch (err) {
    return { error: parseError(source, err) };
  }
  const body = parsed?._meta?.type === "system" ? parsed.system : parsed;
  if (!isObject(body) || !["name", "attributes", "resources"].some((key) => key in body)) {
    return { error: "Isto não parece um sistema de regras: faltam name, attributes e resources." };
  }
  const raw = Object.fromEntries(Object.entries(body).filter(([key]) => !OWN_FIELDS.includes(key)));
  const data = fillSystem(raw);
  const ignored = [];
  compare(raw, data, "", ignored);

  const before = fillSystem(current);
  const lost = [];
  for (const [key, value] of Object.entries(before)) {
    if (OWN_FIELDS.includes(key)) continue;
    if (!(key in raw) && Array.isArray(value) && value.length) lost.push(`"${key}" não veio no JSON: volta ao padrão.`);
  }
  for (const [list, name] of Object.entries(SHEET_KEYS)) {
    const now = new Set(data[list].map((x) => x.key));
    before[list]
      .filter((x) => x.key && !now.has(x.key))
      .forEach((x) => lost.push(`A ${name} "${x.label}" (chave ${x.key}) saiu: as fichas perdem o valor dela.`));
  }
  const errors = [...validateSystem(data), ...referenceErrors(data)];
  const own = Object.fromEntries(OWN_FIELDS.filter((key) => current[key] !== undefined).map((key) => [key, current[key]]));
  return { data: { ...data, ...own }, ignored, errors, lost };
}

export const NODE = { width: 156, height: 46, gapX: 48, gapY: 10, head: 34 };
export const COLUMNS = ["Escolhas", "Atributos e fórmulas", "Perícias e valores", "Barras", "Rolagens"];

/**
 * Blocos e ligações do sistema. Cada bloco: `{ id, list, index, column, label, detail, x, y }`;
 * cada ligação: `{ from, to, kind }`, com kind "usa", "bonus", "soma" ou "tira".
 */
export function systemGraph(draft) {
  const data = withKeys(fillSystem(draft));
  const nodes = [];
  const edges = [];
  const rows = COLUMNS.map(() => 0);
  const add = (list, index, column, label, detail) => {
    const id = `${list}:${data[list][index].key}`;
    const y = NODE.head + rows[column]++ * (NODE.height + NODE.gapY);
    nodes.push({ id, list, index, column, label: label || "sem nome", detail, x: column * (NODE.width + NODE.gapX), y });
    return id;
  };
  const names = new Map();
  const field = (key) => data.infoFields.find((f) => f.key === key)?.label || "campo?";

  data.choiceRules.forEach((r, i) => add("choiceRules", i, 0, `${field(r.field)} = ${r.value || "?"}`, `${r.bonuses.length} bônus`));
  data.attributes.forEach((a, i) => names.set(plain(a.label), add("attributes", i, 1, a.label, `começa em ${a.initial}`)));
  data.formulas.forEach((f, i) => names.set(plain(f.label), add("formulas", i, 1, f.label, f.formula)));
  data.skills.forEach((s, i) => add("skills", i, 2, s.label, "perícia"));
  data.derived.forEach((d, i) => add("derived", i, 2, d.label, d.formula));
  data.resources.forEach((r, i) => add("resources", i, 3, r.label, `máx. ${r.max}${r.lock.on ? " · trava" : ""}`));
  data.rolls.forEach((r, i) => add("rolls", i, 4, r.label, r.formula));

  const ids = new Set(nodes.map((n) => n.id));
  const link = (from, to, kind) => {
    if (from && from !== to && ids.has(from) && ids.has(to) && !edges.some((e) => e.from === from && e.to === to && e.kind === kind)) {
      edges.push({ from, to, kind });
    }
  };
  const uses = (id, ...texts) => texts.forEach((text) => formulaNames(text).forEach((name) => link(names.get(name), id, "usa")));

  data.formulas.forEach((f) => uses(`formulas:${f.key}`, f.formula));
  data.skills.forEach((s) => link(`attributes:${s.attribute}`, `skills:${s.key}`, "usa"));
  data.derived.forEach((d) => uses(`derived:${d.key}`, d.formula));
  data.resources.forEach((r) => {
    const lock = r.lock.on ? [r.lock.onZero, r.lock.unlock.amount] : [];
    uses(`resources:${r.key}`, r.max, r.regen, r.levelGain, ...lock);
  });
  data.rolls.forEach((r) => {
    uses(`rolls:${r.key}`, r.formula);
    r.targets.forEach((t) => link(`rolls:${r.key}`, `resources:${t.bar}`, t.op === "subtrair" ? "tira" : "soma"));
  });
  const targets = { atributo: "attributes", teste: "attributes", pericia: "skills", barraMax: "resources", calculado: "derived" };
  data.choiceRules.forEach((rule) => {
    const id = `choiceRules:${rule.key}`;
    rule.bonuses.forEach((b) => {
      link(id, `${targets[b.target]}:${b.key}`, "bonus");
      uses(id, b.formula);
    });
  });

  const height = NODE.head + Math.max(1, ...rows) * (NODE.height + NODE.gapY);
  const width = COLUMNS.length * NODE.width + (COLUMNS.length - 1) * NODE.gapX;
  return { data, nodes, edges, width, height };
}
