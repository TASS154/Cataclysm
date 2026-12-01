/**
 * Pacote de EXEMPLO: copie esta pasta para criar o seu sistema.
 * Veja docs/SISTEMAS.md para o formato de cada campo.
 */
export default {
  id: "exemplo",
  name: "Meu RPG",
  description: "Pacote mínimo de exemplo para outros mestres.",
  lore: {
    sections: [
      {
        id: "mundo",
        title: "O Mundo",
        content: ["Descreva aqui o seu cenário.", "Cada item do array é um parágrafo."],
      },
    ],
  },
  rules: {
    highlightPatterns: [
      { pattern: "FOR|DES|INT", type: "term" },
      { pattern: "Teste de Atributo", type: "rule" },
    ],
    sections: [
      {
        id: "testes",
        title: "Testes",
        content: ["Para um Teste de Atributo, role 1d20 e some FOR, DES ou INT."],
      },
    ],
  },
};
