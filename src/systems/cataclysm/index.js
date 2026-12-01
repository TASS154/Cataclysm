/**
 * Pacote de sistema: Cataclysm (universo Rampage).
 * Todo conteúdo específico do cenário mora aqui; o app só lê este objeto.
 */
import { loreSections } from "./lore";
import { rulesSections, highlightPatterns } from "./rules";
import { sheet } from "./sheet";

export default {
  id: "cataclysm",
  name: "Cataclysm",
  description: "Sistema Rampage — o cenário original do app.",
  lore: {
    title: "Lore do Universo",
    subtitle: "História do Mundo Original, do Conselho e dos Espíritos que moldaram a realidade.",
    sections: loreSections,
  },
  rules: {
    title: "Regras do Sistema",
    subtitle: "Documento de referência para jogadores. Inspirado em Hunter x Hunter e Jujutsu Kaisen.",
    sections: rulesSections,
    highlightPatterns,
  },
  sheet,
};
