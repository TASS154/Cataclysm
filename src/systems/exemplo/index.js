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
  sheet: {
    attributes: [
      { key: "for", label: "FOR", core: true },
      { key: "des", label: "DES", core: true },
      { key: "int", label: "INT", core: true },
    ],
    resources: [
      // "hp" é a chave que o combate usa para dano; o rótulo pode ser qualquer um.
      { key: "hp", label: "PV", color: "bar-red", maxKey: "maxHp", defaultMax: () => 10, restOnRest: true },
    ],
    derived: [
      {
        key: "defesa",
        label: "Defesa",
        compute: (sheet, stat) => 10 + stat("des"),
        explain: (sheet, stat) => `10 + DES = 10 + ${stat("des")}`,
      },
    ],
    newSheet: { level: 1, bars: { hp: 10, maxHp: 10 } },
  },
};
