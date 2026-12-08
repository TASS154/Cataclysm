/**
 * Pacote de sistema: Cataclysm (universo Rampage).
 * Todo conteúdo específico do cenário mora aqui; o app só lê este objeto.
 */
import { rulesSections, highlightPatterns } from "./rules";
import { sheet } from "./sheet";
import { data } from "./data";

export default {
  id: "cataclysm",
  name: "Cataclysm",
  description: "Sistema Rampage — o cenário original do app.",
  // A lore (./lore.js) é material de apoio do mestre. De propósito, não é ligada aqui:
  // sem seções, a página e os botões de Lore não aparecem para os jogadores.
  rules: {
    title: "Regras do Sistema",
    subtitle: "Documento de referência para jogadores. Inspirado em Hunter x Hunter e Jujutsu Kaisen.",
    sections: rulesSections,
    highlightPatterns,
  },
  sheet,
  data, // versão editável, para outros mestres copiarem pela tela
  dice: {
    criticals: {
      1: { title: "Falha Crítica", detail: "Consequência grave, temporária ou permanente." },
      2: { title: "Falha Leve", detail: "Consequência apenas narrativa." },
      19: { title: "Acerto Crítico (19)", detail: "Dobra os dados de dano." },
      20: { title: "Acerto Crítico (20)", detail: "Dobra os dados de dano e concede vantagem narrativa significativa." },
    },
    // Air Break: total final múltiplo de 7.
    special: {
      name: "Air Break",
      detail: "Total múltiplo de 7 (também com crítico). Dano ×2,5 e recupera metade das barras atuais.",
      recover: true,
      test: (total) => total !== 0 && total % 7 === 0,
    },
  },
};
