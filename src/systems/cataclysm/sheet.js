/**
 * Ficha do Cataclysm (Rampage): atributos, recursos (barras) e valores derivados.
 * Formato documentado em docs/SISTEMAS.md.
 */

export const sheet = {
  /** core: true = atributo principal (atributo inicial, ganho no level-up). */
  attributes: [
    { key: "fis", label: "FIS", core: true },
    { key: "des", label: "DES", core: true },
    { key: "men", label: "MEN", core: true },
    { key: "car", label: "CAR", core: true },
    { key: "inata", label: "Inata" },
    { key: "arteDivina", label: "Arte Divina" },
    { key: "magica", label: "Mágica" },
  ],

  /**
   * Fichas antigas usavam FOR/CON/INT/SAB (as primeiras, str/dex/wis/cha). Retorna os atributos novos
   * ou null quando a ficha não é do formato antigo.
   */
  migrateLegacyStats(stats = {}) {
    const old = ["for", "con", "int", "sab", "str", "wis"];
    if (!old.some((k) => stats[k] !== undefined && stats[k] !== null)) return null;
    // Primeira chave que existir na ficha.
    const n = (...keys) => Number(stats[keys.find((k) => stats[k] != null)]) || 0;
    return {
      fis: stats.fis !== undefined ? n("fis") : Math.ceil((n("for", "str") + n("con")) / 2),
      des: n("des", "dex"),
      men: stats.men !== undefined ? n("men") : Math.ceil((n("int") + n("sab", "wis")) / 2),
      car: n("car", "cha"),
      inata: n("inata"),
      arteDivina: n("arteDivina"),
      magica: n("magica"),
    };
  },

  /** Barras da ficha, na ordem de exibição. */
  resources: [
    {
      key: "inata", label: "PE", color: "bar-blue", aliases: ["pe"],
      maxKey: "maxInata", perLevel: 200, maxEditable: false,
      overheat: "pe", overheatLabel: "PE", turnRegenPerLevel: 10, restOnRest: true,
    },
    {
      key: "ether", label: "Ether", color: "bar-orange",
      maxKey: "maxEther", perLevel: 100, maxEditable: true,
      overheat: "ether", overheatLabel: "Éter", turnRegenPerLevel: 5, restOnRest: true,
    },
    {
      key: "vigor", label: "Vigor", color: "bar-purple",
      maxKey: "maxVigor", perLevel: 50, maxEditable: true,
      overheat: "vigor", overheatLabel: "Vigor", restOnRest: true,
    },
    {
      key: "hp", label: "Vida (HP)", color: "bar-red",
      maxKey: "maxHp", defaultMax: (s) => Number(s?.bars?.hp) || 0, maxEditable: true,
      restOnRest: true,
    },
    {
      key: "sanity", label: "Sanidade Mental", color: "bar-yellow",
      maxKey: "maxSanity", fixedMax: 100,
    },
  ],

  /** Valores calculados exibidos abaixo dos atributos. stat(k) já inclui modos ativos. */
  derived: [
    {
      key: "ca",
      label: "Classe de Armadura (CA)",
      modKey: "caArmorMod",
      modLabel: "Mod. armadura",
      compute: (s, stat) => computeCA(s.level, stat("fis"), stat("des"), s.caArmorMod),
      explain: (s, stat) => {
        const mod = Number(s.caArmorMod) || 0;
        return (
          `floor(1,5×nível + FIS/4 + DES/4) = floor(1,5×${Number(s.level) || 0} + ${stat("fis")}/4 + ${stat("des")}/4)` +
          (mod !== 0 ? ` + armadura ${s.caArmorMod >= 0 ? "+" : ""}${s.caArmorMod}` : "")
        );
      },
    },
  ],

  /** Valores iniciais de uma ficha nova (atributos começam em 0). */
  newSheet: {
    level: 3,
    bars: { inata: 600, ether: 300, vigor: 150, hp: 20, maxHp: 20, sanity: 100, maxSanity: 100 },
  },
};

/** CA = floor(1.5×nível + FIS/4 + DES/4) + armorMod */
export function computeCA(level, fis, des, armorMod = 0) {
  const l = Number(level) || 1;
  return Math.floor(1.5 * l + (Number(fis) || 0) / 4 + (Number(des) || 0) / 4) + (Number(armorMod) || 0);
}
