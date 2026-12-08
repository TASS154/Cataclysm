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
  dice: {
    criticals: {
      1: { title: "Falha Crítica", detail: "Consequência grave, temporária ou permanente." },
      2: { title: "Falha Leve", detail: "Consequência apenas narrativa." },
      19: { title: "Acerto Crítico (19)", detail: "Dobra os dados de dano." },
      20: { title: "Acerto Crítico (20)", detail: "Dobra os dados de dano e concede vantagem narrativa significativa." },
    },
    // Air Break: total final múltiplo de 7.
    isAirBreak: (total) => total !== 0 && total % 7 === 0,
  },
};
