# Pacotes de sistema (usar o app com o seu RPG)

O conteúdo de cenário fica em **pacotes** dentro de `src/systems/`. O app lê o pacote ativo e não depende de nada específico do Cataclysm nas partes já migradas.

```
src/systems/
  index.js          registro: lista os pacotes e escolhe o ativo
  cataclysm/        pacote original (universo Rampage)
    index.js        nome, títulos e ligação com os arquivos abaixo
    lore.js         lore de apoio do mestre (não aparece no app)
    rules.js        seções das regras e termos destacados
    sheet.js        ficha: atributos, recursos (barras) e valores derivados
  exemplo/          pacote mínimo para copiar
    index.js
```

## Criar o seu sistema

1. Copie `src/systems/exemplo/` para `src/systems/<seu-id>/`.
2. Edite o `index.js` (formato abaixo).
3. Registre-o em `src/systems/index.js`:
   ```js
   import meuRpg from "./meu-rpg";
   export const PACKS = { ..., [meuRpg.id]: meuRpg };
   ```
4. Ative-o de um destes jeitos:
   - para todos (build): crie um arquivo `.env` com `VITE_RPG_SYSTEM=meu-rpg`, ou mude `DEFAULT_SYSTEM`;
   - só no seu navegador (para testar): escolha em "Sistema de regras" na tela de login.

## Testar sem Firebase

`npm run dev:local` guarda tudo no navegador (localStorage), sem tocar em nenhum banco. Abas do mesmo navegador se enxergam, então dá para abrir uma como mestre (nome começando com "mestre") e outra como jogador. Desmarque "Continuar conectado" para usar dois nomes ao mesmo tempo.

Para usar o seu próprio projeto do Firebase, copie `.env.example` para `.env` e preencha as chaves `VITE_FIREBASE_*`. Sem isso, o app usa o banco do Cataclysm.

`npm test` confere as fórmulas, os dados 3D, o descanso, a validade das sessões e a sincronização das fichas.

## Formato do pacote

```js
export default {
  id: "meu-rpg",                 // obrigatório, único, sem espaços
  name: "Meu RPG",               // aparece no título da aba, em "Novidades do …" e na importação de fichas
  description: "…",              // opcional; aparece no login
  theme: { accent: "#0f9f8f", accent2: "#2f7fd6" }, // opcional: cores de destaque
  dice: {
    initiative: "1d20+DES",      // fórmula do botão Iniciativa; aceita rótulos de atributo (padrão: "1d20")
    criticals: {                 // texto exibido conforme o número natural do d20 (padrão: nenhum)
      20: { title: "Acerto crítico", detail: "Role os dados de dano duas vezes." },
    },
    isAirBreak: (total) => false, // regra do Cataclysm: avisa o mestre quando devolve true
  },
  lore: {                        // opcional: sem seções, a página e os botões de Lore somem
    title: "Lore",               // título da página /lore (padrão: "Lore")
    subtitle: "",                // texto abaixo do título
    sections: [
      { id: "mundo", title: "O Mundo", content: ["parágrafo 1", "parágrafo 2"] },
    ],
  },
  rules: {
    title: "Regras",             // título da página /regras (padrão: "Regras")
    subtitle: "",
    sections: [ /* mesmo formato das seções da lore */ ],
    highlightPatterns: [
      // termos destacados automaticamente no texto das regras
      { pattern: "FOR|DES|INT", type: "term" },        // type: "term" | "rule" | "important"
      { pattern: "Teste de Atributo", type: "rule" },
    ],
  },
};
```

Todo campo, menos `id`, é opcional: o que faltar recebe um valor padrão.

## Ficha (`sheet`)

Define atributos, barras de recurso e valores calculados da ficha de personagem. A interface da ficha, o descanso, a regeneração por turno, o overheat, os efeitos com dreno e o level-up (máximos por nível) leem estes dados; nenhum deles conhece nomes de atributo ou de barra do Cataclysm.

```js
sheet: {
  attributes: [
    // key: chave salva em sheet.stats; label: texto exibido (padrão: KEY em maiúsculas)
    // core: true = atributo principal (lista do "atributo inicial" e do ritual de level-up)
    { key: "for", label: "FOR", core: true },
    { key: "des", label: "DES", core: true },
    { key: "int", label: "INT", core: true },
  ],
  resources: [
    {
      key: "hp",              // chave salva em sheet.bars (use "hp" para a vida: o combate aplica dano nela)
      label: "PV",            // texto da barra
      color: "bar-red",       // bar-red | bar-blue | bar-orange | bar-purple | bar-yellow | bar-cyan
      maxKey: "maxHp",        // onde o máximo é salvo (padrão: "max" + Key)
      // máximo padrão, quando a ficha não tem valor salvo — use UM dos três:
      perLevel: 100,          //   nível × 100 (e o level-up atualiza o máximo)
      defaultMax: (sheet) => 10, //  função livre
      fixedMax: 100,          //   máximo fixo, não editável
      maxEditable: true,      // o jogador pode editar o máximo (padrão: true, exceto com fixedMax)
      aliases: ["pv"],        // outros nomes aceitos em custos e drenos de efeitos
      restOnRest: true,       // descanso curto/longo e Air Break recuperam esta barra
      turnRegenPerLevel: 5,   // regenera nível × 5 no início do turno
      overheat: "pv",         // chave de overheat: a barra fica travada ao zerar até recuperar metade
      overheatLabel: "PV",    // texto no aviso de overheat
    },
  ],
  derived: [
    // valores calculados exibidos abaixo dos atributos; stat(k) já soma os modos ativos
    {
      key: "defesa",
      label: "Defesa",
      compute: (sheet, stat) => 10 + stat("des"),
      explain: (sheet, stat) => `10 + DES = 10 + ${stat("des")}`, // opcional: fórmula exibida
      modKey: "defesaMod",    // opcional: campo numérico extra salvo na ficha (ex.: armadura)
      modLabel: "Mod.",
    },
  ],
  // opcional: converte atributos de um formato antigo; retorne null se a ficha já está no formato atual
  migrateLegacyStats: (stats) => null,
  // valores de uma ficha nova (atributos começam em 0)
  newSheet: { level: 1, bars: { hp: 10, maxHp: 10 } },
}
```

Compatibilidade: as chaves (`key`, `maxKey`) são as mesmas gravadas no Firestore e nos JSON exportados, então fichas antigas do Cataclysm abrem sem conversão. No histórico de level-up o máximo anterior fica em `<maxKey>Before` (ex.: `maxInataBefore`), como antes.

## O que já está no pacote e o que ainda não está

Já vêm do pacote:

- nome do sistema (título da aba, "Novidades do …", texto de importação de fichas);
- cores de destaque, fórmula de iniciativa, críticos e Air Break;
- página de regras (título, subtítulo, seções e destaques);
- página de lore (título, subtítulo e seções);
- **ficha (etapa 2):** atributos e rótulos, atributos principais, migração de fichas antigas, barras de recurso (rótulo, cor, máximo, edição), CA e outros valores derivados, overheat, regeneração por turno, descanso curto/longo, máximos por nível no level-up e drenos de efeitos.

Ainda estão fixos no código, previstos para as próximas etapas:

- perícias: o app não tem perícias separadas hoje; quando houver, entram em `sheet.skills`;
- custos de habilidade (tipo inata/magia/arte → barra PE/Éter/Vigor) em `AbilityCard.jsx` e `CharacterSheet.jsx`, e `MAGIC_FIELDS` em `rampageRules.js`;
- level-up: dados de PV (d12 por nível + ΔFIS), 3 pontos livres, nível 10 de "ficha em campanha" (`rampageRules.js`, `LevelUpRitual.jsx`);
- ferimentos 25/50/75% e dicas (`woundTier`, `tipText`), e o destaque verde/vermelho do 20 e do 1 natural;
- foco (Inspiração/Certeza) e as regras de descanso longo em `App.jsx` e `sheetModel.js`;
- raios do Kaka (`userPersonalizations.js`, gasta PE fixo);
- inventário e habilidades (`Inventory.jsx`, `AbilityCard.jsx`);
- efeitos de zona, mapa e rodadas (`src/utils/zoneEffects.js`, `mapAreas.js`, `roundTracker.js`);
- as demais cores (`src/styles/themes.css`) e o changelog (`src/data/changelogData.js`).

## Decisões registradas

### Etapa 2 (ficha), 01/12/2026

- Os dados ficam em `system.sheet`; `src/utils/rampageRules.js` continua exportando `CORE_STATS`, `ALL_STATS`, `STAT_LABELS`, `EMPTY_STATS`, `getBarMaxes` etc., agora calculados a partir do pacote, para não mexer em todos os componentes que já os importavam. Foi acrescentado `RESOURCES`, `getResource`, `resourceMax` e `resourceDefaultMax`.
- A fórmula da CA (`computeCA`) saiu de `rampageRules.js` e foi para `src/systems/cataclysm/sheet.js`.
- Comportamento conferido comparando, no navegador, a versão nova de `rampageRules.js` com a versão anterior (do git) em 1.300 fichas aleatórias: migração, máximos, descanso, overheat, regeneração, level-up, desfazer level-up e efeitos deram o mesmo resultado.
- Duas diferenças mínimas e intencionais: (1) apagar o campo de máximo da Vida grava o PV atual como máximo em vez de 0 (a tela já mostrava o PV atual nesse caso); (2) o botão −/+ da Vida com máximo salvo 0 usa o PV atual como teto, igual ao resto do app.
- `getBarMaxes` agora devolve todas as barras do pacote (no Cataclysm, inclui `sanity: 100`).
- Efeitos com dreno aceitam qualquer barra do pacote (antes só hp/PE/Éter/Vigor; no Cataclysm isso passa a incluir Sanidade).
- O Air Break do painel do mestre recupera as barras com `restOnRest` (no Cataclysm, as mesmas quatro de antes).
