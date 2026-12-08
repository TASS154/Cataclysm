/**
 * O Cataclysm no formato dos sistemas criados pela tela (ver ../custom.js), para servir de base a outros.
 * A mesa continua usando o pacote de código; um teste confere que os dois dão os mesmos números.
 * A lore fica de fora de propósito: é material do mestre.
 */
import { highlightPatterns, rulesSections } from "./rules";

const bar = (key, label, color, max, extra) => ({ key, label, color, max, rest: true, lock: false, editable: true, regen: "", ...extra });

export const data = {
  name: "Cataclysm",
  description: "Baseado no sistema Rampage.",
  accent: "#8b6cf0",
  accent2: "#22b8cf",
  startLevel: 3,
  initiative: "1d20",
  attributes: [
    ...["FIS", "DES", "MEN", "CAR"].map((label) => ({ key: label.toLowerCase(), label, initial: 0, core: true })),
    { key: "inata", label: "INATA", initial: 0, core: false },
    { key: "arteDivina", label: "ARTE", initial: 0, core: false },
    { key: "magica", label: "MAGICA", initial: 0, core: false },
  ],
  resources: [
    bar("inata", "PE", "bar-blue", "NIVEL * 200", { lock: true, editable: false, regen: "NIVEL * 10" }),
    bar("ether", "Éter", "bar-orange", "NIVEL * 100", { lock: true, regen: "NIVEL * 5" }),
    bar("vigor", "Vigor", "bar-purple", "NIVEL * 50", { lock: true }),
    bar("hp", "PV", "bar-red", "20"),
    bar("sanity", "Sanidade", "bar-yellow", "100", { rest: false, editable: false }),
  ],
  derived: [{ key: "ca", label: "Classe de Armadura", formula: "1,5 * NIVEL + FIS / 4 + DES / 4", adjust: true }],
  abilityTypes: [
    { key: "inata", label: "Inata", resource: "inata", fields: "" },
    { key: "magia", label: "Magia", resource: "vigor", fields: "Metamagia, Manipulação, Invocação, Conjuração, Transmutação, Abjuração" },
    { key: "arte", label: "Arte Divina", resource: "ether", fields: "" },
  ],
  fieldDiscount: "30 + 10 * min(1; max(0; NIVEL - 12)) + 10 * min(1; max(0; NIVEL - 16))",
  levelUp: { points: 3, auto: true, die: 12, hpAttribute: "fis" },
  focus: { inspiration: "Inspiração", max: 3, certainty: "Certeza", certaintyValue: 19 },
  criticals: [
    { value: 1, title: "Falha Crítica", detail: "Consequência grave, temporária ou permanente." },
    { value: 2, title: "Falha Leve", detail: "Consequência apenas narrativa." },
    { value: 19, title: "Acerto Crítico (19)", detail: "Dobra os dados de dano." },
    { value: 20, title: "Acerto Crítico (20)", detail: "Dobra os dados de dano e concede vantagem narrativa significativa." },
  ],
  special: { name: "Air Break", multiple: 7, detail: "Dano ×2,5 e recupera metade das barras atuais.", recover: true },
  rules: rulesSections.map((s) => ({ title: s.title, text: [].concat(s.content).join("\n\n") })),
  terms: highlightPatterns.map((p) => p.pattern.split("|").join(", ")).join(", "),
};
