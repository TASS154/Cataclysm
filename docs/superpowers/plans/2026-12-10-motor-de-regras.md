# Motor de regras (etapa 1) — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dar aos sistemas criados pela tela contas com dados e arredondamento, fórmulas salvas, bônus por escolha, vida por nível escrita à mão, barras que travam com regras e rolagens que afetam barras.

**Architecture:** `formula.js` ganha dados e arredondamento. Um módulo novo, `src/systems/engine.js`, calcula bônus, travas e rolagens a partir dos dados do sistema. `buildPack` expõe isso como ganchos opcionais do pacote (`sheet.bonuses`, `sheet.rolls`, `resource.lock`, `resource.levelGain`). `rampageRules.js` e `sheetModel.js` consultam esses ganchos quando existem. Pacotes em código, que não os têm, seguem o caminho de hoje sem mudança.

**Tech Stack:** React 19, Vite, Firebase. Testes com `node --test` (`npm test`). Módulos que leem o sistema ativo são carregados em teste com `vite.ssrLoadModule` e `localStorage` falso (ver `load()` em `tests/customSystem.test.js`).

**Spec:** `docs/superpowers/specs/2026-12-10-motor-de-regras-design.md`

## Global Constraints

- Nada de texto do mestre é executado como código: toda conta passa por `compileFormula`.
- Textos da interface em português, curtos, dizendo o que fazer (tom de `validateSystem`).
- Arredondamento: `"baixo"` (padrão, igual a hoje), `"cima"`, `"proximo"`.
- Teto de 100 dados por conta (`MAX_DICE` de `src/utils/dice.js`); lados de 2 a 1000.
- Comparação de escolhas com `plain()` de `formula.js` (sem maiúsculas, acentos e espaços nas pontas).
- Sistemas antigos (`lock: true`, `levelUp.die`, sem os campos novos) e o pacote Cataclysm se comportam exatamente como hoje.
- Mensagem para conta com dado num campo de valor: "Este campo não rola dados. Use uma rolagem."

## Review Focus

1. **Sistema criado antes desta mudança** (`lock: true`, `levelUp.die: 8`, `hpAttribute`) → abre, valida e sobe de nível igual a hoje. Teste na Task 2 e na Task 6.
2. **Sigla de atributo que termina em d + dígito ou colide com `NOMEdM`** (como `FORD`, ou o atributo `D8`) → o editor avisa em vez de ler errado em silêncio. Teste na Task 2.
3. **Campo de lista cuja opção o mestre removeu, com fichas que ainda têm esse valor** → a ficha mostra o texto salvo, a regra não casa, e nada quebra. Teste na Task 3.
4. **Barra travada com `onZero` acima do valor de destrave, ou `valor` sem regeneração** → o editor avisa (`systemWarnings`). Teste na Task 2; o comportamento em jogo é testado na Task 7.
5. **Rolagem que subtrai de uma barra travada, ou que passa do máximo ou abaixo de 0** → é recusada com aviso, ou limitada entre 0 e o máximo. Teste na Task 8.

---

### Task 1: Dados e arredondamento no leitor de contas

**Files:**
- Modify: `src/systems/formula.js`
- Test: `tests/formula.test.js` (novo)

**Interfaces:**
- Produces:
  - `compileFormula(text, names = [], extra = {}, options = {})`, com `options = { round?: "baixo"|"cima"|"proximo", dice?: boolean }`. A assinatura atual continua válida.
    - Sem dado: devolve `{ run(values) => number }`.
    - Com `dice: true`: devolve `{ run, roll(values, roller = rollDie) => { total, dice: [{ sides, value }], capped: boolean } }`.
    - Se `dice` não for `true` e a conta tiver dado: `{ error: "Este campo não rola dados. Use uma rolagem." }`.
    - `run` numa conta com dado conta cada dado como 0 (só serve para checar a conta).
  - `formulaNames(text) => string[]`: nomes citados, já passados por `plain`, sem funções. Serve para detectar ciclos.
  - `splitNameDice(name, known: Set<string>) => { name, sides } | null`: separa `FORd8` em `for` e `8` quando o que sobra é conhecido.

- [ ] **Step 1: Escrever os testes que falham**

```js
// tests/formula.test.js
import test from "node:test";
import assert from "node:assert/strict";
import { compileFormula, formulaNames } from "../src/systems/formula.js";

const seq = (...vals) => { let i = 0; return () => vals[i++ % vals.length]; };
const roll = (text, values = {}, roller = () => 1, extra = {}) =>
  compileFormula(text, Object.keys(values), extra, { dice: true }).roll(values, roller);

test("dados: NdM, nome antes do d, função antes do d e conta entre parênteses", () => {
  assert.equal(roll("3d8 + 2", {}, seq(8)).total, 26);
  assert.equal(roll("FORd8", { for: 3 }, seq(2)).total, 6);
  assert.equal(roll("FORd8", { for: 3 }).dice.length, 3);
  assert.equal(roll("mod(FOR)d6", { for: 14 }, seq(6), { mod: (v) => Math.floor((v - 10) / 2) }).total, 12);
  assert.equal(roll("(NIVEL+1)d4", { nivel: 2 }, seq(4)).total, 12);
  assert.equal(roll("d20", {}, seq(17)).total, 17);
});

test("dados: contagem abaixo de 1 não rola nada e acima de 100 para em 100", () => {
  assert.deepEqual(roll("FORd8", { for: 0 }).dice, []);
  assert.equal(roll("FORd8", { for: -2 }).total, 0);
  const big = roll("FORd6", { for: 500 });
  assert.equal(big.dice.length, 100);
  assert.equal(big.capped, true);
});

test("campo de valor recusa dado", () => {
  assert.equal(compileFormula("2d6", []).error, "Este campo não rola dados. Use uma rolagem.");
  assert.ok(compileFormula("2d1", [], {}, { dice: true }).error);
  assert.ok(compileFormula("2d1001", [], {}, { dice: true }).error);
});

test("arredondamento por campo", () => {
  const r = (round) => compileFormula("7 / 2", [], {}, { round }).run({});
  assert.equal(r(undefined), 3);
  assert.equal(r("baixo"), 3);
  assert.equal(r("cima"), 4);
  assert.equal(r("proximo"), 4);
  assert.equal(compileFormula("-7 / 2", [], {}, { round: "cima" }).run({}), -3);
});

test("formulaNames lista nomes sem funções", () => {
  assert.deepEqual(formulaNames("mod(FOR) + BÔNUS * NIVEL + FORd8").sort(), ["bonus", "for", "nivel"]);
});
```

- [ ] **Step 2: Rodar e ver falhar.** Comando: `node --test tests/formula.test.js`. Esperado: FAIL (`roll` não existe).

- [ ] **Step 3: Implementar em `src/systems/formula.js`**
  - O tokenizador já gera um nome só para `FORd8`. Ao ler um nome que não é conhecido, tente `splitNameDice`, que separa no último `d\d+`.
  - Depois de um `)` ou de um número, um nome de token `d<dígitos>` (como em `3d8` ou `(x)d8`) vira um nó de dado.
  - Um `d<dígitos>` solto no início de um termo vale `1d<lados>`.
  - Nó de dado: avalia a contagem, aplica `Math.floor`, rola `max(0, contagem)` dados, no máximo 100 (marcando `capped`), e soma os valores.
  - O arredondamento usa a mesma folga de `1e-9` de hoje, nas três direções.
  - Importe `rollDie` de `../utils/dice.js`. Esse arquivo não importa nada do app, então não cria ciclo.

- [ ] **Step 4: Rodar e ver passar.** Comandos: `node --test tests/formula.test.js` e depois `npm test`. Esperado: tudo PASS. Os testes de conta em `customSystem.test.js` continuam passando.

- [ ] **Step 5: Commit** — `git add src/systems/formula.js tests/formula.test.js && git commit -m "Contas com dados e arredondamento por campo"`

---

### Task 2: Formato novo, fórmulas salvas e validação

**Files:**
- Modify: `src/systems/custom.js`
- Test: `tests/customSystem.test.js`

**Interfaces:**
- Consumes: `compileFormula(..., { round, dice })`, `formulaNames`, `splitNameDice` (Task 1).
- Produces (dados salvos; o JSON exportado tem exatamente este formato):
  - Topo:
    - `formulas: [{ key, label, formula, round }]`
    - `choiceRules: [{ key, field, value, bonuses: [{ target, key, formula, round }] }]`, com `target` ∈ `"atributo"|"teste"|"pericia"|"barraMax"|"calculado"`
    - `rolls: [{ key, label, formula, round, targets: [{ bar, op }] }]`, com `op` ∈ `"somar"|"subtrair"`
    - `rounds: { initiative, modifier, fieldDiscount }`
  - Em `resources[i]`:
    - `levelGain: ""`
    - `round: { max, regen, levelGain }`
    - `lock: { on, onZero, regenWhileLocked, restUnlocks, unlock: { type, amount } }`, com `type` ∈ `"valor"|"rodadas"|"turnos"|"nivel"|"manual"`
  - Em `derived[i]`: `round: "baixo"`.
  - Em `infoFields[i]`: `type: "texto"|"lista"`, `options: string[]`.
  - Leitura de formato antigo: `lock: true` vira `{ on: true, onZero: "", regenWhileLocked: true, restUnlocks: true, unlock: { type: "valor", amount: "MAX / 2" } }`; `lock: false` vira o mesmo com `on: false`.
  - `fillSystem` completa e limpa estruturas aninhadas: objetos e listas de objetos dentro de itens, e listas de textos em `options`.
  - `systemWarnings(data) => [{ tab, text }]`: avisos que não impedem salvar.
  - `formulaScope(data) => { names: string[], compile(text, { round, dice, extraNames }) }`: nomes aceitos (`NIVEL`, atributos e fórmulas salvas) e o compilador com `mod`. Substitui o `formulaTools` interno.

- [ ] **Step 1: Escrever os testes que falham** (em `tests/customSystem.test.js`)

```js
test("formato novo sobrevive a fillSystem e ao JSON, e lock antigo é convertido", () => {
  const data = fillSystem({
    name: "X",
    attributes: [{ key: "for", label: "FOR" }],
    formulas: [{ key: "bonus", label: "BONUS", formula: "NIVEL * 5", round: "cima", lixo: 1 }],
    choiceRules: [{ key: "r1", field: "race", value: "Yotun", bonuses: [{ target: "atributo", key: "for", formula: "BONUS" }] }],
    rolls: [{ key: "cura", label: "Cura", formula: "2d8", targets: [{ bar: "hp", op: "somar" }] }],
    resources: [{ key: "hp", label: "Vida", max: "10", lock: true, levelGain: "1d8" }],
    infoFields: [{ key: "race", label: "Raça", type: "lista", options: ["Yotun", 3, ""] }],
  });
  assert.equal(data.formulas[0].lixo, undefined);
  assert.equal(data.formulas[0].round, "cima");
  assert.equal(data.choiceRules[0].bonuses[0].round, "baixo");
  assert.deepEqual(data.resources[0].lock.unlock, { type: "valor", amount: "MAX / 2" });
  assert.equal(data.resources[0].lock.on, true);
  assert.deepEqual(data.infoFields[0].options, ["Yotun", "3"]);
  assert.deepEqual(fillSystem(JSON.parse(JSON.stringify(data))), data);
});

test("validação: fórmula salva com ciclo, dado em campo de valor, alvo inexistente", () => {
  const base = { name: "X", attributes: [{ key: "for", label: "FOR" }], levelUp: { points: 0 } };
  const errs = (extra) => validateSystem({ ...base, ...extra }).map((e) => e.text).join("\n");
  assert.match(errs({ formulas: [{ label: "A", formula: "B" }, { label: "B", formula: "A + 1" }] }), /ciclo/i);
  assert.match(errs({ formulas: [{ label: "A", formula: "1d6" }] }), /não rola dados/);
  assert.match(errs({ choiceRules: [{ field: "nada", value: "x", bonuses: [] }] }), /campo/i);
  assert.match(errs({ choiceRules: [{ field: "race", value: "x", bonuses: [{ target: "atributo", key: "zzz", formula: "1" }] }] }), /atributo/i);
  assert.match(errs({ rolls: [{ label: "R", formula: "1d6", targets: [{ bar: "zzz", op: "somar" }] }] }), /barra/i);
  assert.equal(errs({ rolls: [{ label: "R", formula: "FORd6 + BONUS", targets: [{ bar: "hp", op: "somar" }] }], formulas: [{ label: "BONUS", formula: "NIVEL" }] }), "");
});

test("avisos: sigla que colide com NOMEdM e trava que não destrava", () => {
  const warn = (extra) => systemWarnings(fillSystem({ name: "X", levelUp: { points: 0 }, ...extra })).map((w) => w.text).join("\n");
  assert.match(warn({ attributes: [{ key: "a", label: "COND" }, { key: "b", label: "CON" }] }), /COND/);
  assert.match(warn({ resources: [{ key: "hp", label: "Vida", max: "10", lock: { on: true, onZero: "MAX", unlock: { type: "valor", amount: "MAX / 2" } } }] }), /destrava/i);
  assert.match(warn({ resources: [{ key: "hp", label: "Vida", max: "10", regen: "", lock: { on: true, regenWhileLocked: false, unlock: { type: "valor", amount: "MAX" } } }] }), /só o mestre/i);
});

test("sistema antigo continua válido e sem avisos novos", () => {
  const old = { ...template("d20"), resources: [{ key: "hp", label: "PV", max: "8", lock: true }] };
  assert.deepEqual(validateSystem(old), []);
});
```

- [ ] **Step 2: Rodar e ver falhar.** Comando: `npm test`. Esperado: FAIL nos testes novos.

- [ ] **Step 3: Implementar `fillSystem` aninhado.**
  - Troque `like`/`shape` por um `shapeDeep(template, value)` recursivo. Convenção: um objeto no modelo é completado campo a campo; `[modelo]` é uma lista de itens com aquele modelo; `[""]` é uma lista de textos (descarta os vazios).
  - Antes de dar forma ao item, converta `lock` booleano para o objeto.
  - Junte `formulas`, `choiceRules` e `rolls` a `ITEMS`, `LIMITS` (40, 60, 20) e `NEW_KEY_FALLBACK` (`"formula"`, `"regra"`, `"rolagem"`).
  - Em `finishSystem`, limpe as referências a itens removidos, como já é feito para perícias.

- [ ] **Step 4: Implementar `formulaScope` e a validação nova.**
  - Siglas de fórmulas salvas seguem as mesmas regras das siglas de atributo e não podem repetir siglas de atributo.
  - Ciclos são achados com `formulaNames` e uma busca em profundidade. Mensagem: `Fórmulas salvas: "A" e "B" se usam em ciclo.`.
  - Contas de valor: `max`, `regen`, `derived.formula`, `formulas`, `bonuses.formula`, `lock.onZero` e `lock.unlock.amount` (essas duas aceitam `MAX`), compiladas sem dado.
  - Contas de rolagem: `levelGain` e `rolls.formula`, compiladas com `dice: true`.
  - `choiceRules.field` precisa existir em `infoFields`. O alvo de cada bônus precisa existir na lista certa: atributo (para `atributo` e `teste`), perícia, barra ou valor calculado.
  - `lock.unlock.amount` só é exigido quando o tipo não é `manual`. Para `nivel`, `rodadas` e `turnos`, precisa dar ao menos 1 com a ficha inicial.
  - As abas onde cada erro aparece: `formulas` em `basico`; `rolls`, `infoFields` e as barras em `ficha`; `choiceRules` em `jogo`.

- [ ] **Step 5: Implementar `systemWarnings`.** Avisos:
  - sigla A que, somada a `d` + dígitos, ou cujo prefixo antes do último `d<dígitos>`, coincide com outra sigla;
  - `onZero` maior ou igual ao valor de destrave, calculados com a ficha inicial e `MAX` = máximo inicial: "… destrava na primeira mudança.";
  - destrave por `valor` com `regenWhileLocked: false` e nenhuma rolagem que some na barra: "… só o mestre destrava.".

  `SystemEditorPage` mostra esses avisos abaixo dos erros, em tom de aviso, sem bloquear o botão Salvar.

- [ ] **Step 6: Rodar e ver passar.** Comando: `npm test`. Esperado: PASS, incluindo "os modelos prontos são válidos".

- [ ] **Step 7: Commit** — `git commit -am "Formato novo dos sistemas: fórmulas salvas, bônus por escolha, rolagens e travas"`

---

### Task 3: Motor — valores, fórmulas salvas e bônus

**Files:**
- Create: `src/systems/engine.js`
- Modify: `src/systems/custom.js` (`buildPack`)
- Test: `tests/engine.test.js` (novo)

**Interfaces:**
- Consumes: `fillSystem`, `formulaScope` (Task 2).
- Produces `createEngine(data)` (dados já passados por `fillSystem`), que devolve:
  - `values(sheet, stats) => Record<string, number>`: `nivel`, atributos por sigla `plain` e fórmulas salvas, calculadas em ordem.
  - `bonuses(sheet, baseStats) => Array<{ target, key, value, source, ruleKey }>`. `source` tem a forma `"<rótulo do campo>: <valor salvo na ficha>"`. As contas de bônus usam `baseStats`, que são os atributos sem bônus de regras.
  - `sumBonuses(bonuses, target) => Record<key, number>`.
  - `bonusNotices(before, after) => string[]`: uma linha por bônus que subiu, no formato `"Subiu: FOR +5 → +10 (Raça: Yotun)"`. Lista só os que aumentaram ou apareceram.
  - `evaluate(text, sheet, stats, { round, extra })` e `roll(text, sheet, stats, { round, extra }) => { total, dice, capped }`. `extra` acrescenta nomes como `{ max: 20 }`.
- `buildPack` passa a expor:
  - `sheet.bonuses(sheet, baseStats)`;
  - `sheet.engine` (o objeto de `createEngine`);
  - `resources[i].lock` (configuração normalizada, ou ausente);
  - `resources[i].levelGain` (texto, ou ausente);
  - `sheet.rolls` (lista);
  - `derived[i].compute`, que agora soma os bônus `calculado`.
- O valor da escolha é lido em `sheet.characterInfo[field]`.

- [ ] **Step 1: Escrever os testes que falham**

```js
// tests/engine.test.js
import test from "node:test";
import assert from "node:assert/strict";
import { fillSystem } from "../src/systems/custom.js";
import { createEngine } from "../src/systems/engine.js";

const data = fillSystem({
  name: "X", levelUp: { points: 0 },
  attributes: [{ key: "for", label: "FOR" }, { key: "res", label: "RES" }],
  formulas: [{ key: "by", label: "BONUS_YOTUN", formula: "NIVEL * 5" }],
  infoFields: [{ key: "race", label: "Raça", type: "lista", options: ["Yotun"] }],
  choiceRules: [{ key: "y", field: "race", value: "Yotun", bonuses: [
    { target: "atributo", key: "for", formula: "BONUS_YOTUN" },
    { target: "atributo", key: "res", formula: "FOR / 2" },
    { target: "teste", key: "for", formula: "2" },
  ] }],
});
const engine = createEngine(data);
const sheet = (level, race) => ({ level, stats: { for: 10, res: 0 }, characterInfo: { race } });

test("regra casa sem maiúsculas, acentos e espaços", () => {
  for (const race of ["Yotun", "yotun", "  YÓTUN "]) assert.equal(engine.bonuses(sheet(1, race), { for: 10, res: 0 }).length, 3, race);
  assert.equal(engine.bonuses(sheet(1, "Yotunn"), { for: 10, res: 0 }).length, 0);
  assert.equal(engine.bonuses(sheet(1, undefined), { for: 10, res: 0 }).length, 0);
});

test("contas de bônus usam atributos sem bônus e acompanham o nível", () => {
  const b = engine.bonuses(sheet(2, "Yotun"), { for: 10, res: 0 });
  assert.deepEqual(engine.sumBonuses(b, "atributo"), { for: 10, res: 5 });
  assert.deepEqual(engine.sumBonuses(b, "teste"), { for: 2 });
  assert.equal(b[0].source, "Raça: Yotun");
});

test("FOR - BONUS_YOTUN tira exatamente o bônus", () => {
  const s = sheet(3, "Yotun");
  const stats = { for: 10 + 15, res: 5 };
  assert.equal(engine.evaluate("FOR - BONUS_YOTUN", s, stats), 10);
});

test("aviso lista o que subiu", () => {
  const before = engine.bonuses(sheet(1, "Yotun"), { for: 10, res: 0 });
  const after = engine.bonuses(sheet(2, "Yotun"), { for: 10, res: 0 });
  assert.deepEqual(engine.bonusNotices(before, after), ["Subiu: FOR +5 → +10 (Raça: Yotun)"]);
});
```

- [ ] **Step 2: Rodar e ver falhar.** Comando: `node --test tests/engine.test.js`. Esperado: FAIL (módulo inexistente).

- [ ] **Step 3: Implementar `src/systems/engine.js` e ligar em `buildPack`.**
  - `engine.js` importa só `formula.js` e `custom.js`, nunca `src/systems/index.js`.
  - Os rótulos usados nos avisos e em `source` vêm de `data.attributes`, `skills`, `resources` e `derived`.
  - Em `buildPack`, a conta `max` de cada barra passa a usar `formulaScope` (aceita fórmulas salvas), com o `round` do campo.

- [ ] **Step 4: Rodar e ver passar.** Comando: `npm test`. Esperado: PASS.

- [ ] **Step 5: Commit** — `git commit -am "Motor de regras: fórmulas salvas e bônus por escolha"`

---

### Task 4: Bônus na ficha (atributos, testes, perícias, máximos)

**Files:**
- Modify: `src/utils/sheetModel.js` (`getEffectiveStats` e o novo `getRollStats`)
- Modify: `src/utils/rampageRules.js` (`resourceMax`, `skillCheck`)
- Modify, nas chamadas que rolam: `src/components/DiceRoller.jsx:59-62,193`, `src/components/EditorLayout.jsx:214,283`, `src/components/SessionFeed.jsx:100`, `src/components/SessionGmPanel.jsx:224`, `src/components/CharacterSheet.jsx:243,250,941`
- Modify: `src/components/CharacterSheet.jsx:844` (mostrar a origem dos bônus)
- Test: `tests/customSystem.test.js`

**Interfaces:**
- Consumes: `system.sheet.bonuses` (Task 3); vale `undefined` em pacotes de código.
- Produces:
  - `getEffectiveStats(sheet)` = base + modos + bônus `atributo`. Assinatura igual à de hoje.
  - `getRollStats(sheet)` = `getEffectiveStats` + bônus `teste`.
  - `getSheetBonuses(sheet) => bonuses[]`: chama `SHEET.bonuses(sheet, base + modos)`, ou devolve `[]`.
  - `resourceMax(res, sheet)` passa a somar os bônus `barraMax` em cima do valor de hoje (exceto `fixedMax`).
  - `skillCheck(key, sheet).bonus` passa a somar os bônus `pericia`.

- [ ] **Step 1: Escrever os testes que falham.** Use `load()` com um sistema de teste que tenha uma regra de raça com bônus em atributo, teste, perícia e `barraMax` na vida.

```js
const raced = await load({ ...template("simples"), id: "sis-raca", name: "Raça",
  infoFields: [{ key: "race", label: "Raça" }],
  skills: [{ key: "luta", label: "Luta", attribute: "cor" }],
  choiceRules: [{ key: "y", field: "race", value: "yotun", bonuses: [
    { target: "atributo", key: "cor", formula: "NIVEL * 5" }, { target: "teste", key: "agi", formula: "3" },
    { target: "pericia", key: "luta", formula: "2" }, { target: "barraMax", key: "hp", formula: "4" } ] }] });

test("bônus de escolha entram nos atributos, testes, perícias e máximos", () => {
  const s = raced.buildUpdatedSheet({ id: "a", level: 2, stats: { cor: 1, agi: 0 }, characterInfo: { race: "Yotun" } });
  assert.equal(raced.getEffectiveStats(s).cor, 11);
  assert.equal(raced.getEffectiveStats(s).agi, 0);
  assert.equal(raced.getRollStats(s).agi, 3);
  assert.equal(raced.skillCheck("luta", s).bonus, 2);
  assert.equal(raced.getBarMaxes(s).hp, 10 + 11 * 2 + 2 * 5 + 4);
  const other = { ...s, characterInfo: { race: "Elfo" } };
  assert.equal(raced.getEffectiveStats(other).cor, 1);
});
```

  Também acrescente uma linha ao teste "sem dado de vida…" existente, confirmando que `simple.getEffectiveStats` não muda para uma ficha sem raça.

- [ ] **Step 2: Rodar e ver falhar.** Comando: `npm test`. Esperado: FAIL.

- [ ] **Step 3: Implementar em `sheetModel.js` e `rampageRules.js`.** Para evitar dependência circular, `rampageRules` lê `SHEET.bonuses` direto do pacote, sem importar `sheetModel`. Crie em `rampageRules` um `sheetBonuses(sheet)` interno que recalcula base + modos ele mesmo (copie as quatro linhas de `getEffectiveStats` em vez de importar).

- [ ] **Step 4: Trocar as chamadas que rolam.**
  - Onde se monta `statResolver(...)` ou `abilityDice(...)` para rolar, passe `getRollStats(sheet)`.
  - Onde só se mostra o valor do atributo, continue com `getEffectiveStats`.
  - `CharacterSheet` recebe a prop nova `rollStats`, passada por `EditorLayout`.
  - Na linha 844 da ficha, quando houver bônus de regra no atributo, mostre "13 (10 + 3 de Raça: Yotun)" como dica (`title`) e um marcador discreto.

- [ ] **Step 5: Rodar e conferir.** Comando: `npm test` (PASS). Depois, `npm run dev:local`: crie um sistema com raça e confirme, na ficha, o valor com bônus e a rolagem de teste com o bônus somado.

- [ ] **Step 6: Commit** — `git commit -am "Bônus por escolha na ficha e nas rolagens"`

---

### Task 5: Campos de escolha e aviso do que subiu

**Files:**
- Modify: `src/components/CharacterSheet.jsx:578-590` (campo de texto ou lista)
- Modify: `src/utils/sheetModel.js` (`withBonusNotices`)
- Modify: o funil de gravação da ficha em `src/components/EditorLayout.jsx` (a função que recebe `onUpdateSheet` e grava). Se o painel do mestre grava fichas por outro caminho, ele também passa por `withBonusNotices`.
- Create: `src/components/BonusNotices.jsx`
- Test: `tests/customSystem.test.js`

**Interfaces:**
- Consumes: `getSheetBonuses` (Task 4) e `system.sheet.engine.bonusNotices` (Task 3).
- Produces:
  - `withBonusNotices(prev, next) => next` com `pendingNotices: string[]` acrescido; não repete linhas iguais e guarda no máximo 20.
  - `dismissNotices(sheet) => sheet` com `pendingNotices: []`.
  - `pendingNotices` entra em `emptySheet` e é completado em `buildUpdatedSheet`.

- [ ] **Step 1: Escrever o teste que falha** (com o `raced` da Task 4):

```js
test("subir de nível grava o que subiu, e fechar limpa", () => {
  const s1 = raced.buildUpdatedSheet({ id: "a", level: 1, stats: { cor: 1 }, characterInfo: { race: "Yotun" } });
  const s2 = raced.withBonusNotices(s1, { ...s1, level: 2 });
  assert.deepEqual(s2.pendingNotices, ["Subiu: COR +5 → +10 (Raça: Yotun)"]);
  assert.deepEqual(raced.withBonusNotices(s2, { ...s2 }).pendingNotices, s2.pendingNotices);
  assert.deepEqual(raced.dismissNotices(s2).pendingNotices, []);
  const removed = { ...s1, characterInfo: { race: "Opção que saiu da lista" } };
  assert.equal(raced.getEffectiveStats(removed).cor, 1);
});
```

- [ ] **Step 2: Rodar e ver falhar.** Comando: `npm test`. Esperado: FAIL.

- [ ] **Step 3: Implementar `withBonusNotices` e `dismissNotices`, e ligar no funil de gravação.**

- [ ] **Step 4: Campo de lista na ficha.**
  - `type: "lista"` vira um `<select>` com as opções e uma primeira opção vazia.
  - Se o valor salvo não está na lista, ele aparece como uma opção extra, marcada "(fora da lista)".
  - `BonusNotices` mostra `pendingNotices` no topo da ficha, com o botão "Entendi" (`dismissNotices`). Só aparece para o dono da ficha.

- [ ] **Step 5: Conferir.** Comando: `npm test` (PASS). Depois, `npm run dev:local`: suba o nível de uma ficha com raça e veja o aviso. Recarregue a página: o aviso continua até clicar em "Entendi".

- [ ] **Step 6: Commit** — `git commit -am "Campos de lista e aviso do que subiu"`

---

### Task 6: Vida por nível escrita à mão

**Files:**
- Modify: `src/utils/rampageRules.js` (`rollLevelUpDice`, `applyLevelUpHp`, `undoLastLevelUp`)
- Modify: `src/components/LevelUpRitual.jsx:58-74,138,256-300`
- Test: `tests/customSystem.test.js`

**Interfaces:**
- Consumes: `resources[i].levelGain` e `system.sheet.engine.roll` (Task 3); `getRollStats` (Task 4).
- Produces:
  - `rollLevelUpGains(sheetAfterPoints, fromLevel, toLevel, roller?) => Array<{ key, label, rolls: [{ level, total, dice }], gain }>`: uma entrada por barra com `levelGain`; a conta é rolada `toLevel - fromLevel` vezes, com `getRollStats(sheetAfterPoints)` e `NIVEL` = `toLevel`.
  - `applyLevelUpHp(sheet, from, to, { gains })`: com `gains`, soma cada `gain` em `bars[maxKey]` e em `bars[key]` (limitado ao novo máximo). O máximo-base inicial é `bars[maxKey]` ou, se vazio, `resourceDefaultMax`. Guarda `<maxKey>Before` e `<key>Before` no snapshot.
  - `undoLastLevelUp` restaura `<maxKey>Before` e `<key>Before` de todas as barras com `levelGain`.
  - O caminho `LEVEL_UP.die` fica intocado e só é usado quando nenhuma barra tem `levelGain`.

- [ ] **Step 1: Escrever os testes que falham.**

```js
const gained = await load({ ...template("simples"), id: "sis-vida", name: "Vida",
  resources: [{ key: "hp", label: "Vida", color: "bar-red", max: "10", levelGain: "CORd6 + 2" }] });

test("vida por nível rola a conta uma vez por nível com os valores finais", () => {
  const s = gained.buildUpdatedSheet({ id: "a", level: 1, bars: { hp: 10 }, stats: { cor: 2 } });
  const gains = gained.rollLevelUpGains({ ...s, stats: { ...s.stats, cor: 3 } }, 1, 3, () => 6);
  assert.equal(gains[0].rolls.length, 2);
  assert.equal(gains[0].gain, 2 * (3 * 6 + 2));
  const { sheet, snapshot } = gained.applyLevelUpHp({ ...s, stats: { ...s.stats, cor: 3 } }, 1, 3, { gains });
  assert.equal(sheet.bars.maxHp, 10 + 40);
  assert.equal(sheet.bars.hp, 50);
  const undone = gained.undoLastLevelUp({ ...sheet, levelUpHistory: [{ ...snapshot, deltas: { cor: 1 } }] }).sheet;
  assert.equal(undone.bars.maxHp, 10);
  assert.equal(undone.bars.hp, 10);
});

test("sistema antigo com dado de vida segue como hoje", async () => {
  const old = await load({ ...template("d20"), id: "sis-velho", name: "Velho" });
  const s = old.buildUpdatedSheet({ id: "a", level: 1, bars: { hp: 8, maxHp: 8 }, stats: {} });
  const { sheet } = old.applyLevelUpHp(s, 1, 2, { rolls: [{ kind: "level", value: 5 }] });
  assert.equal(sheet.bars.maxHp, 13);
});
```

- [ ] **Step 2: Rodar e ver falhar.** Comando: `npm test`. Esperado: FAIL.

- [ ] **Step 3: Implementar em `rampageRules.js`.**

- [ ] **Step 4: `LevelUpRitual`.**
  - Com barras que têm `levelGain`, a prévia mostra `"<Barra>: rolará <conta> × <n níveis>"`.
  - O botão "Rolar e confirmar" chama `rollLevelUpGains` com a ficha já com os pontos distribuídos.
  - A animação mostra cada dado de `rolls[].dice`, com rótulo `"Nível N"`.
  - Os resultados entram no `levelUpHistory`, como hoje.

- [ ] **Step 5: Conferir.** Comando: `npm test` (PASS). Depois, `npm run dev:local`: suba dois níveis num sistema com `CORd6 + 2` e depois desfaça.

- [ ] **Step 6: Commit** — `git commit -am "Vida por nível escrita como conta"`

---

### Task 7: Barras que travam com regras

**Files:**
- Modify: `src/utils/rampageRules.js` (funções de overheat, `applyTurnRegen`, `applyLevelUpHp`)
- Modify: `src/utils/sheetModel.js:177-190` (`applyLongRest`)
- Modify: `src/utils/sessionCombatTick.js:52-64` (`applyTickModes`)
- Modify: `src/components/CharacterSheet.jsx` (botão "Destravar", só para o mestre, e as rodadas que faltam na barra)
- Test: `tests/customSystem.test.js` e `tests/rest.test.js`

**Interfaces:**
- Consumes: `resources[i].lock` e `engine.evaluate` (Task 3).
- Produces:
  - `lockConfig(res)`: devolve `res.lock` ou, em pacotes de código com `res.overheat`, `{ on: true, onZero: "", regenWhileLocked: true, restUnlocks: true, unlock: { type: "valor", amount: "MAX / 2" } }`.
  - `syncOverheatFlags(sheet)`: ao zerar, trava, aplica `onZero` (com `MAX` = `resourceMax`) e grava `lockInfo[key] = { at: Date.now(), roundsLeft, turnsLeft, level }`.
  - `clearOverheatIfRecovered(sheet)`: só para o tipo `valor`.
  - `tickLocks(sheet, mode) => { sheet, log }`: `mode` `"round"` desconta `roundsLeft` e `"turnStart"` desconta `turnsLeft`; ao chegar a 0, destrava e registra `"<Barra> destravou."` no log.
  - `unlockBar(sheet, key) => sheet`.
  - `applyTurnRegen`: pula as barras travadas com `regenWhileLocked: false`.
  - `applyLevelUpHp`: destrava as barras do tipo `nivel` quando o novo nível ≥ `amount`.
  - `applyLongRest`: só destrava as barras com `restUnlocks`.
  - `sheet.lockInfo` entra em `emptySheet` como `{}`.

- [ ] **Step 1: Escrever os testes que falham.**
  - `locks = await load(...)`, a partir do modelo "simples", com `levelUp: { points: 0 }` e quatro barras além da `hp`. Todas têm `max: "10"`, `regen: "2"` e trava ligada:
    - `a`, rótulo "A": rodadas 3, `onZero` `MAX / 2`;
    - `b`: nível 3;
    - `c`: manual, `restUnlocks: false`;
    - `d`: valor `MAX / 2`, `regenWhileLocked: false`.
  - `base = locks.buildUpdatedSheet({ id: "a", level: 1, stats: {} })`.
  - Para o descanso longo destravar alguma coisa, a ficha não pode estar "saudável" (`isCharacterHealthyForLongRest`); confira essa condição ao montar o teste.

```js
test("trava por rodadas: vai para metade e fica 3 rodadas sem poder gastar", () => {
  let s = locks.syncOverheatFlags({ ...base, bars: { ...base.bars, a: 0 } });
  assert.equal(s.bars.a, 5);
  assert.equal(locks.canSpendResource(s, "a"), false);
  for (let i = 0; i < 2; i++) s = locks.tickLocks(s, "round").sheet;
  assert.equal(locks.canSpendResource(s, "a"), false);
  assert.deepEqual(locks.tickLocks(s, "round").log, ["A destravou."]);
});
test("trava por nível, manual com descanso desligado, e sem regenerar", () => {
  const zeroed = locks.syncOverheatFlags({ ...base, bars: { ...base.bars, b: 0, c: 0, d: 0 } });
  assert.equal(locks.canSpendResource(locks.applyLevelUpHp(zeroed, 1, 2, { rolls: [] }).sheet, "b"), false);
  assert.equal(locks.canSpendResource(locks.applyLevelUpHp(zeroed, 1, 3, { rolls: [] }).sheet, "b"), true);
  const rested = locks.applyLongRest(zeroed);
  assert.equal(locks.canSpendResource(rested, "c"), false);
  assert.equal(locks.canSpendResource(locks.unlockBar(rested, "c"), "c"), true);
  assert.equal(locks.applyTurnRegen(zeroed).bars.d, 0);
});
```

  Os testes de `tests/rest.test.js` (Cataclysm) precisam continuar passando sem mudança.

- [ ] **Step 2: Rodar e ver falhar.** Comando: `npm test`. Esperado: FAIL nos testes novos.

- [ ] **Step 3: Implementar em `rampageRules.js` e `sheetModel.js`.**

- [ ] **Step 4: Ligar `tickLocks` em `applyTickModes`.**
  - Chame para cada `mode` já processado (`"round"`, `"turnStart"`) e junte os logs.
  - Na ficha: barra travada mostra "travada · 2 rodadas", "até o nível 3", "até o mestre destravar" ou "até 50"; para o mestre, mostra também o botão "Destravar".

- [ ] **Step 5: Conferir.** Comando: `npm test` (PASS). Depois, `npm run dev:local`: em uma sessão com controle de rodadas, zere uma barra e avance 3 rodadas.

- [ ] **Step 6: Commit** — `git commit -am "Barras que travam com regras de destrave"`

---

### Task 8: Rolagens que afetam barras

**Files:**
- Modify: `src/utils/rampageRules.js` (`applyRollToBars`)
- Modify: `src/components/CharacterSheet.jsx` (botões das rolagens, perto das barras)
- Test: `tests/customSystem.test.js`

**Interfaces:**
- Consumes: `system.sheet.rolls` e `engine.roll` (Task 3); `getRollStats` (Task 4); `canSpendResource` (Task 7).
- Produces:
  - `rollSheetRoll(sheet, rollKey, roller?) => { total, dice, capped }`.
  - `applyRollToBars(sheet, rollKey, total) => { sheet, changes: [{ key, from, to }] } | { error }`.
    - Recusa com `"<Barra> está travada."` quando há `subtrair` numa barra travada.
    - Limita cada barra entre 0 e `resourceMax`.
    - Depois aplica `syncOverheatFlags` e `clearOverheatIfRecovered`.

- [ ] **Step 1: Escrever os testes que falham.**

```js
test("rolagem soma e subtrai em barras, com limites e trava", () => {
  // sistema: rolls [{ key: "dreno", formula: "2d6", targets: [{ bar: "hp", op: "somar" }, { bar: "mana", op: "subtrair" }] }]
  const out = rolls.applyRollToBars({ ...s, bars: { hp: 8, mana: 3 } }, "dreno", 5);
  assert.deepEqual([out.sheet.bars.hp, out.sheet.bars.mana], [10, 0]);
  const locked = rolls.syncOverheatFlags({ ...s, bars: { hp: 8, mana: 0 } });
  assert.equal(rolls.applyRollToBars(locked, "dreno", 5).error, "Mana está travada.");
});
```

- [ ] **Step 2: Rodar e ver falhar.** Comando: `npm test`. Esperado: FAIL.

- [ ] **Step 3: Implementar e ligar os botões.**
  - O botão rola com `rollSheetRoll`, mostra o resultado pelo mesmo caminho que as habilidades usam (`onRollAbility`, que leva ao feed da sessão e aos dados 3D) e grava com `applyRollToBars`.
  - Se houver erro, use `notifyError`.

- [ ] **Step 4: Conferir.** Comando: `npm test` (PASS). Depois, `npm run dev:local`: clique numa rolagem e veja as barras mudarem e a entrada no feed.

- [ ] **Step 5: Commit** — `git commit -am "Rolagens da ficha que afetam barras"`

---

### Task 9: Editor simples, documentação e versão

**Files:**
- Create: `src/components/FormulaInput.jsx`
- Modify: `src/pages/SystemEditorPage.jsx` (abas Básico, Ficha e Jogo; avisos), `src/pages/SystemEditorPage.css`
- Modify: `docs/SISTEMAS.md`, `src/data/changelogData.js`, `package.json` (versão)
- Test: `npm test`, `npm run build` e verificação na tela

**Interfaces:**
- Consumes: tudo das Tasks 2 a 8.
- Produces: `FormulaInput({ label, value, onChange, round, onRound, dice = false, scope, extraNames = [] })`. É uma caixa de texto com o seletor ↓ ↑ ≈ (títulos "Arredondar para baixo / para cima / para o mais próximo") e o erro da conta embaixo, calculado com `scope.compile` na hora.

- [ ] **Step 1: `FormulaInput`, usado em todos os campos de conta que o editor já tem** (máximo, recuperação, calculados, desconto, quanto o atributo soma).

- [ ] **Step 2: Básico.** Seção "Fórmulas salvas", feita com `ItemList`: sigla, conta e arredondamento.

- [ ] **Step 3: Ficha.**
  - **Barra.** "Vida por nível" aparece aberto na `hp` e recolhido nas outras, como "Ganho por nível".
  - **Trava ao zerar.** Liga com uma caixa e, quando ligada, mostra:
    - "Ao zerar, vai para" (conta com `MAX`);
    - "Regenera travada";
    - "Descanso longo destrava";
    - "Destrava" (valor, rodadas, turnos, nível ou só pelo mestre), com o campo da quantidade.
  - **Campos de personagem.** Tipo texto ou lista, e as opções (uma por linha).
  - **Rolagens.** Seção nova: nome, conta com dado e alvos (barra + somar/subtrair).
  - Para sistemas novos, os menus "Dado de vida" e "Atributo que dá vida" saem. Para sistemas com `levelUp.die`, eles continuam aparecendo, com a dica "Equivale a 1d<N> por nível em Vida por nível".

- [ ] **Step 4: Jogo.** Seção "Bônus por escolha":
  - campo (os de personagem);
  - valor (lista de opções quando o campo é lista, texto quando não é);
  - bônus: alvo (Atributo, Teste de atributo, Perícia, Máximo de barra, Valor calculado), item e conta.

- [ ] **Step 5: Documentação e versão.**
  - Em `docs/SISTEMAS.md`, atualize a tabela de abas e a seção **Contas**. Acrescente:
    - dados nas contas;
    - fórmulas salvas;
    - arredondamento;
    - a regra "bônus enxergam atributos sem bônus";
    - bônus por escolha;
    - travas;
    - rolagens;
    - vida por nível.
  - Acrescente uma entrada em `changelogData.js` e suba a versão menor no `package.json`, seguindo o padrão dos últimos releases.

- [ ] **Step 6: Conferir.**
  - Comandos: `npm test` e `npm run build`. Esperado: tudo PASS e build sem erros.
  - Em `npm run dev:local`, faça o roteiro completo:
    1. crie um sistema a partir de "Estilo d20";
    2. adicione `BONUS_RACA = NIVEL * 5`, a lista de raças e a regra para Yotun;
    3. ponha vida por nível `1d8 + mod(CON)` e trava por 3 rodadas na Mana;
    4. crie a rolagem Cura `2d8` → PV;
    5. baixe o JSON, importe de novo e veja que nada se perdeu;
    6. crie uma ficha, escolha Yotun, suba de nível, zere a Mana e avance as rodadas.
  - Tire uma captura de cada aba do editor.

- [ ] **Step 7: Commit** — `git commit -am "Editor: fórmulas salvas, bônus por escolha, rolagens e travas; versão nova"`
