/** Partes da ficha que um sistema pode trocar; sem isso, valem estas. As chaves são as gravadas no banco. */
export const DEFAULT_INFO_FIELDS = [
  { key: "class", label: "Classe", placeholder: "Ex: Guerreiro, Mago..." },
  { key: "race", label: "Raça/Origem", placeholder: "Ex: Humano, Elfo..." },
  { key: "background", label: "Background", placeholder: "Ex: Soldado, Erudito..." },
  { key: "alignment", label: "Alinhamento", placeholder: "Ex: Leal e Bom, Caótico e Neutro..." },
  { key: "age", label: "Idade", placeholder: "Ex: 25 anos" },
  { key: "height", label: "Altura", placeholder: "Ex: 1,80m" },
  { key: "weight", label: "Peso", placeholder: "Ex: 75kg" },
];
export const DEFAULT_COINS = [
  { key: "gold", label: "Ouro" },
  { key: "silver", label: "Prata" },
];
export const DEFAULT_EQUIPMENT_SLOTS = [
  { key: "head", label: "Cabeça" },
  { key: "chest", label: "Peitoral" },
  { key: "hands", label: "Mãos" },
  { key: "legs", label: "Pernas" },
  { key: "feet", label: "Pés" },
  { key: "accessory", label: "Acessório" },
];

/** Pontos que melhoram a próxima rolagem. Um nome vazio desliga aquele tipo. */
export const DEFAULT_FOCUS = { inspiration: "Inspiração", max: 3, certainty: "Certeza", certaintyValue: 19 };
