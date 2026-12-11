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
    data.js         o mesmo sistema no formato da tela, para outros mestres copiarem
  custom.js         sistemas criados pela tela: formato, validação e modelos
  formula.js        leitor das contas
  defaults.js       dados do personagem, moedas e equipamento padrão
  exemplo/          pacote mínimo para copiar
    index.js
```

## Criar pela tela

O mestre abre **Menu › Sistemas de regras** e cria um sistema a partir de um modelo (Simples, Estilo d20, Percentual ou Em branco), de um arquivo, ou copiando outro sistema, inclusive o Cataclysm. Não precisa editar código nem publicar o app. O editor tem quatro abas:

| Aba | O que define |
|---|---|
| Básico | nome, cores, dado dos testes (1d20, 2d6, 1d100…), somar e tirar alto ou tirar o valor ou menos, iniciativa, atributos, perícias e fórmulas salvas |
| Ficha | barras (máximo, recuperação por turno, vida ou ganho por nível, descanso, trava ao zerar e como destrava), valores calculados, rolagens, tipos de habilidade com campos e desconto, dados do personagem (texto ou lista), moedas e equipamento |
| Jogo | subida de nível, bônus por escolha (raça, classe, origem), pontos de sorte (Inspiração e Certeza no Cataclysm), resultados especiais do dado, regra do múltiplo (Air Break) e condições |
| Textos | regras, termos em destaque e lore |

**Arquivos.** "Baixar" gera um JSON com `_meta.type: "system"`. Ao importar, `fillSystem` descarta o que não é do formato e o sistema entra como um novo, de quem importou.

**Modo avançado.** O botão "Avançado" do editor abre o ambiente em blocos (quem afeta quem) e o modo JSON, que confere o texto antes de aplicar. O formato está em [MANUAL-SISTEMAS.md](MANUAL-SISTEMAS.md), o mesmo texto que o app mostra e copia.

**Contas.** Quase todo número do editor é uma conta. Aceitam `+ - * /`, parênteses, `NIVEL`, as siglas dos atributos e as fórmulas salvas, sem diferenciar maiúsculas ou acentos. Funções: `mod(FOR)` (quanto o atributo soma na rolagem), `min(A; B)`, `max(A; B)`, `piso(A)` e `teto(A)`. O editor confere cada conta enquanto você digita e mostra o erro embaixo do campo. O texto é lido por `src/systems/formula.js` e nunca executado como código.

**Arredondamento.** Ao lado de cada conta há três botões: ↓ para baixo (o padrão, como sempre foi), ↑ para cima e ≈ para o mais próximo. Vale só para aquele campo e é aplicado no resultado final da conta.

**Dados nas contas.** Só a vida por nível (e o ganho por nível das outras barras) e as rolagens rolam dados. Nos outros campos, uma conta com dado é recusada com "Este campo não rola dados. Use uma rolagem."

- `2d8`, `d8` (o mesmo que `1d8`) e `3d8 + mod(DES) + FOR`;
- `FORd8`: um d8 para cada ponto de FOR; `mod(FOR)d8`: um d8 para cada ponto do modificador; `(NIVEL + 1)d6`: a quantidade vem da conta;
- os lados vão de 2 a 1000. Se a quantidade der menos de 1, não rola nada (vale 0). Acima de 100 dados, a rolagem para em 100 e avisa;
- uma sigla que termina em `d` e números (`COND`) pode ser lida como dado. O editor avisa quando ela parece outra sigla mais um dado (`COND` = `CON` + `d`).

**Fórmulas salvas.** Na aba Básico, dê uma sigla a uma conta (`BONUS_RACA = NIVEL * 5`) e use a sigla em qualquer outra. Segue as regras das siglas de atributo (sem espaço, sem repetir, sem colidir com `NIVEL`, funções ou dados). Pode usar atributos, `NIVEL` e outras fórmulas salvas, mas não em ciclo (A usa B e B usa A): o editor recusa. Não rola dados.

**Atributos nas contas.** `FOR` numa conta vale a base da ficha mais os bônus por escolha que miram FOR. Para tirar um bônus, escreva `FOR - BONUS_RACA`. Há uma exceção, para não entrar em ciclo: **as contas dos bônus enxergam os atributos sem bônus** (e as fórmulas salvas que elas usam também). Por isso, `FOR - BONUS_RACA` tira o bônus exato quando a conta dele não lê atributos, como `NIVEL * 5`. Os modos ativos (os botões da ficha) continuam fora dos máximos das barras e das contas da trava, como antes, mas entram nas contas dos bônus.

**Bônus por escolha.** Na aba Jogo: "se o campo Raça for Yotun, ganha estes bônus". Escolha o campo (um dos dados do personagem), o valor e os bônus. Maiúsculas, acentos e espaços nas pontas não contam na comparação. Cada bônus é uma conta e vai em:

- **Atributo:** soma no valor do atributo, e com isso em tudo que o usa;
- **Teste de atributo:** soma só no que rola com o atributo: o teste, as perícias ligadas a ele, a iniciativa, as rolagens da ficha, a vida por nível, o dano das habilidades e a quantidade de dados de `FORd8`;
- **Perícia**, **Máximo de barra** ou **Valor calculado**.

Os bônus não são gravados na ficha: são refeitos a cada leitura. Trocar de raça tira os bônus antigos e põe os novos na hora. A ficha mostra de onde vem cada bônus (FOR 13, sendo 3 de Raça: Yotun). Quando um bônus sobe, por exemplo ao subir de nível, o jogador vê um aviso "Subiu", que fica na ficha até ele fechar. Para o jogador escolher em vez de digitar, mude o campo para **lista** na aba Ficha e escreva as opções, uma por linha.

**Vida por nível.** Na barra de vida, "Vida por nível" é uma conta com dado (`1d8 + mod(CON)`), rolada uma vez para cada nível ganho, com os atributos já com os pontos novos. O total soma no máximo e na vida atual, e os dados aparecem na subida de nível. As outras barras têm a mesma opção, recolhida, como "Ganho por nível". Com ela preenchida, o campo Máximo vira o máximo inicial; os bônus de "Máximo de barra" somam por cima, sem ser gravados. Desfazer a subida de nível volta o máximo de antes.

Sistemas antigos com dado de vida (`levelUp.die`) continuam iguais: um dado por nível, mais um por ponto no atributo que dá vida. Só eles mostram os menus "Dado de vida" e "Atributo que dá vida", com a dica "Equivale a 1d8 por nível em Vida por nível". Se a Vida por nível for preenchida, ela é rolada no lugar do dado.

**Travas.** Uma barra (menos a vida) pode travar ao zerar: enquanto travada, não pode ser gasta. Ao ligar "Trava ao zerar", escolha:

- **Ao zerar, vai para:** uma conta, que aceita `MAX` (o máximo da barra). Em branco, fica em 0. Esta conta e a do destrave têm o seu arredondamento (↓ por padrão);
- **Destrava:** ao chegar a um valor (conta com `MAX`, como `MAX / 2`, o jeito antigo), depois de algumas rodadas, depois de alguns turnos do personagem, ao chegar a um nível, ou só pelo mestre. A quantidade de rodadas, turnos ou o nível é calculada no momento em que a barra trava: `NIVEL + 1` (o padrão) quer dizer o nível seguinte ao da trava. Se a conta der um nível que o personagem já tem, a barra destrava no nível seguinte. Rodadas e turnos só contam no controle de rodadas da sessão; fora dele, a barra espera outro destrave. O mestre sempre pode destravar à mão, na ficha ou em Ferramentas → Combate, na sessão;
- **Regenera travada:** se a recuperação por turno continua enquanto trava;
- **Descanso longo destrava:** ligado por padrão.

O editor avisa quando o valor ao zerar já alcança o de destrave (a barra destravaria na primeira mudança) e quando nada recupera a barra travada (só o mestre destravaria). Um sistema antigo com a trava ligada abre como "vai para 0, destrava em `MAX / 2`".

**Rolagens.** Na aba Ficha, uma rolagem tem nome, uma conta que pode rolar dados (`2d8`) e as barras em que o resultado soma ou tira (Cura: `2d8`, soma em PV). Aparecem como botões na ficha. O resultado fica entre 0 e o máximo de cada barra, entra no histórico da sessão como as outras rolagens, e uma rolagem que tira de uma barra travada é recusada com aviso. Por enquanto elas não mostram os dados 3D: o feed mostra o total e os dados que caíram, como "Cura (5+3)".

**Onde fica.** Em `systems/{id}` no Firestore, com `ownerUsername` e `updatedAt`. O navegador guarda uma cópia (`rpgSystemData`) para abrir sem esperar o banco e avisa quando há versão nova. `src/systems/custom.js` transforma esses dados num pacote igual aos descritos abaixo.

**Chaves.** A chave de um atributo ou barra é criada uma vez e não muda quando o nome muda, porque os valores das fichas são salvos por ela.

**Fichas.** Cada ficha nova guarda `systemId`. As que não têm esse campo são do Cataclysm. A lista mostra as fichas do sistema em uso; as demais ficam em "De outros sistemas" e abrem trocando de sistema, para os campos não se misturarem.

**Sessões.** A sessão guarda o sistema do mestre. Só entram nela fichas desse sistema, e quem está usando outro recebe a opção de trocar.

O que só existe em pacotes de código: conversão de fichas antigas, regra especial que não seja "múltiplo de", e contas com condições (dá para imitar com `min` e `max`, como no desconto do Cataclysm em `data.js`, ou com bônus por escolha). Tokens de NPC não têm as barras do sistema, então não travam.

## Criar por código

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

`npm test` confere as fórmulas (com dados, arredondamento e fórmulas salvas), os bônus por escolha, a vida por nível, as travas, as rolagens da ficha, os dados 3D, o descanso, a validade das sessões e a sincronização das fichas.

## Formato do pacote

```js
export default {
  id: "meu-rpg",                 // obrigatório, único, sem espaços
  name: "Meu RPG",               // aparece no título da aba, em "Novidades do …" e na importação de fichas
  description: "…",              // opcional; aparece no login
  theme: { accent: "#0f9f8f", accent2: "#2f7fd6" }, // opcional: cores de destaque
  dice: {
    initiative: "1d20+DES",      // fórmula do botão Iniciativa; aceita rótulos de atributo (padrão: "1d20")
    criticals: {                 // texto exibido conforme o número natural do dado de teste (padrão: nenhum)
      20: { title: "Acerto crítico", detail: "Role os dados de dano duas vezes." },
    },
    test: "1d20",                // dado dos testes (padrão: "1d20")
    rollUnder: false,            // true: sucesso é tirar o valor do atributo ou menos
    // opcional: avisa o mestre quando test(total) devolve true; recover: oferece recuperar metade das barras
    special: { name: "Air Break", detail: "…", recover: true, test: (total) => total % 7 === 0 },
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
  conditions: [{ id: "queimando", label: "Queimando", icon: "🔥" }], // opcional: condições dos tokens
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
      turnRegenPerLevel: 5,   // regenera nível × 5 no início do turno (ou turnRegen: (sheet) => número)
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
  // opcional: quanto o atributo soma na rolagem (padrão: o próprio valor)
  rollValue: (value) => Math.floor((value - 10) / 2),
  // tipos de habilidade; resource: chave da barra gasta, ou null
  // fields (opcional): campos de magia; o dominado pelo personagem custa menos
  abilityTypes: [{ value: "magia", label: "Magias", resource: "mana" }],
  fieldDiscount: (level) => 30,  // % de desconto no campo dominado (padrão: 0)
  // opcional: perícias; o valor fica em sheet.skills[key] e se junta ao atributo (ou null)
  skills: [{ key: "furtividade", label: "Furtividade", attribute: "des" }],
  // opcional: pontos que melhoram um teste; um nome vazio desliga aquele tipo
  focus: { inspiration: "Inspiração", max: 3, certainty: "Certeza", certaintyValue: 19 },
  // opcionais, com padrão em defaults.js: textos da aba Info, moedas e peças de armadura
  infoFields: [{ key: "clan", label: "Clã", placeholder: "" }],
  coins: [{ key: "gold", label: "Ouro" }],
  equipmentSlots: [{ key: "head", label: "Cabeça" }],
  // por nível: pontos livres, bônus no atributo inicial, dado de vida (0 = segue defaultMax)
  // e o atributo em que cada ponto ganho rola mais um dado
  levelUp: { points: 3, auto: 1, die: 12, hpAttribute: null },
  // valores de uma ficha nova (atributos começam em `initial`, ou 0)
  newSheet: { level: 1, bars: { hp: 10, maxHp: 10 } },
}
```

Compatibilidade: as chaves (`key`, `maxKey`) são as mesmas gravadas no Firestore e nos JSON exportados, então fichas antigas do Cataclysm abrem sem conversão. No histórico de level-up o máximo anterior fica em `<maxKey>Before` (ex.: `maxInataBefore`), como antes.

## O que já está no pacote e o que ainda não está

Já vêm do pacote:

- tipos de habilidade e a barra que gastam, pontos e dado de vida por nível, modificador de rolagem e condições dos tokens;
- nome do sistema (título da aba, "Novidades do …", texto de importação de fichas);
- dado e tipo de teste, perícias, pontos de sorte, dados do personagem, moedas e equipamento;
- cores de destaque, fórmula de iniciativa, resultados especiais e Air Break;
- página de regras (título, subtítulo, seções e destaques);
- página de lore (título, subtítulo e seções);
- **ficha (etapa 2):** atributos e rótulos, atributos principais, migração de fichas antigas, barras de recurso (rótulo, cor, máximo, edição), CA e outros valores derivados, overheat, regeneração por turno, descanso curto/longo, máximos por nível no level-up e drenos de efeitos.

Iguais em todos os sistemas, de propósito:

- quanto cada descanso recupera, e as vantagens (um dado a mais, fica o melhor);
- o brilho dos extremos (1, 2, 19 e 20), que só existe no d20; em sistemas de tirar baixo, as cores se invertem;
- mapa, áreas, rodadas e efeitos por turno;
- as cores de fundo e texto (`src/styles/themes.css`).

Exclusivo da mesa do Cataclysm: os raios do Kaka (`userPersonalizations.js`).

## Tour de novidades

Os passos ficam em `src/data/tourSteps.js`. Mudar `TOUR_VERSION` oferece o tour de novo a todas as contas. O estado fica em `users/{nome}/preferences/tour` (`version`, `step`, `done`), e `done` só é gravado pelo botão Concluir do último passo.

## Decisões registradas

### Etapa 2 (ficha), 01/12/2026

- Os dados ficam em `system.sheet`; `src/utils/rampageRules.js` continua exportando `CORE_STATS`, `ALL_STATS`, `STAT_LABELS`, `EMPTY_STATS`, `getBarMaxes` etc., agora calculados a partir do pacote, para não mexer em todos os componentes que já os importavam. Foi acrescentado `RESOURCES`, `getResource`, `resourceMax` e `resourceDefaultMax`.
- A fórmula da CA (`computeCA`) saiu de `rampageRules.js` e foi para `src/systems/cataclysm/sheet.js`.
- Comportamento conferido comparando, no navegador, a versão nova de `rampageRules.js` com a versão anterior (do git) em 1.300 fichas aleatórias: migração, máximos, descanso, overheat, regeneração, level-up, desfazer level-up e efeitos deram o mesmo resultado.
- Duas diferenças mínimas e intencionais: (1) apagar o campo de máximo da Vida grava o PV atual como máximo em vez de 0 (a tela já mostrava o PV atual nesse caso); (2) o botão −/+ da Vida com máximo salvo 0 usa o PV atual como teto, igual ao resto do app.
- `getBarMaxes` agora devolve todas as barras do pacote (no Cataclysm, inclui `sanity: 100`).
- Efeitos com dreno aceitam qualquer barra do pacote (antes só hp/PE/Éter/Vigor; no Cataclysm isso passa a incluir Sanidade).
- O Air Break do painel do mestre recupera as barras com `restOnRest` (no Cataclysm, as mesmas quatro de antes).
