# Manual de sistemas de regras (formato JSON)

Este manual descreve o JSON de um sistema de RPG do app. Ele serve para o mestre e para uma IA que vá montar ou mudar o sistema.

## Se você é uma IA

1. Responda com **um único bloco JSON completo**, no formato abaixo. O que ficar de fora volta ao padrão.
2. Use **somente** os campos deste manual. O app descarta campo desconhecido.
3. Não mude a `key` de um item que já existe: é por ela que as fichas guardam os valores.
4. Contas são **texto** (`"max": "10 + CON"`), mesmo quando são um número.
5. O JSON não aceita comentários nem vírgula sobrando.
6. Na dúvida sobre uma regra do mestre, pergunte antes de inventar.

Para usar o resultado: **Sistemas de regras → Editar → Avançado → JSON**, cole e escolha **Conferir e aplicar**. Depois **Salvar**.

## Formato geral

```
{ "_meta": { "type": "system", "version": 1 }, "system": { ... } }
```

| Campo de `system` | O que é |
|---|---|
| `name` | nome do sistema (obrigatório) |
| `description` | descrição curta |
| `accent`, `accent2` | cores, como `"#0f9f8f"` |
| `startLevel` | nível de uma ficha nova |
| `test` | dado dos testes: de 1 a 10 dados iguais (`"1d20"`, `"2d6"`, `"1d100"`) |
| `rollUnder` | `true`: tem sucesso quem tira o valor ou menos. `false`: soma e tira alto |
| `modifier` | quanto um atributo soma no teste, usando `VALOR`. Ex.: `"(VALOR - 10) / 2"`. Vazio: soma o próprio valor |
| `initiative` | rolagem de iniciativa, como `"1d20+DES"` |
| `fieldDiscount` | desconto (%) do campo dominado nas habilidades, usando `NIVEL` |
| `rounds` | arredondamento de `initiative`, `modifier` e `fieldDiscount` |
| `terms` | palavras destacadas nas regras, separadas por vírgula |

Listas: `attributes`, `skills`, `formulas`, `resources`, `derived`, `rolls`, `abilityTypes`, `infoFields`, `coins`, `equipmentSlots`, `choiceRules`, `criticals`, `conditions`, `rules`, `lore`.
Objetos: `levelUp`, `focus`, `special`.

Máximos: 20 atributos, 60 perícias, 10 barras, 20 valores calculados, 20 rolagens, 40 fórmulas salvas, 60 bônus por escolha (20 bônus em cada), 10 barras por rolagem, 100 opções por campo.

## Chaves

Todo item de lista tem uma `key`: só letras e números, começando por letra, sem repetir na mesma lista. Os outros campos apontam para a chave, **não** para o nome. A barra de vida tem sempre a chave `"hp"`.

## Contas

Aceitam `+ - * /`, parênteses, números, `NIVEL`, a sigla (`label`) dos atributos e das fórmulas salvas, sem diferenciar maiúsculas e acentos.

Funções: `mod(FOR)` (quanto o atributo soma na rolagem), `min(A; B)`, `max(A; B)`, `piso(A)`, `teto(A)`. Separe os argumentos com `;`.

**Arredondamento.** Cada conta tem o seu, no campo `round`: `"baixo"` (padrão), `"cima"` ou `"proximo"`.

**Dados.** Só `levelGain` e a `formula` de `rolls` rolam dados:

- `2d8`, `d8`, `3d8 + mod(DES) + FOR`;
- `FORd8`: um d8 por ponto de FOR; `mod(FOR)d8`: um por ponto do modificador; `(NIVEL + 1)d6`: a quantidade vem da conta;
- de d2 a d1000, no máximo 100 dados. Quantidade menor que 1 vale 0.

**Bônus nas contas.** `FOR` vale a base da ficha mais os bônus por escolha. Nas contas dos próprios bônus, os atributos entram sem bônus. Para tirar um bônus: `FOR - BONUS_RACA`.

## `attributes`

`{ "key": "for", "label": "FOR", "initial": 10, "core": true }`

`label` é a sigla (sem espaços; não pode ser `NIVEL`, `VALOR`, o nome de uma função nem algo como `d6`). `initial` é o valor de uma ficha nova. `core: true` permite pôr pontos de nível nele.

## `skills`

`{ "key": "atletismo", "label": "Atletismo", "attribute": "for" }`

`attribute` é a chave de um atributo, ou `""`.

## `formulas` (fórmulas salvas)

`{ "key": "bonusraca", "label": "BONUS_RACA", "formula": "NIVEL * 5", "round": "baixo" }`

Dá uma sigla a uma conta. Não rola dados e não pode formar ciclo.

## `resources` (barras)

| Campo | O que é |
|---|---|
| `key`, `label` | chave e nome |
| `color` | `bar-red`, `bar-blue`, `bar-orange`, `bar-purple`, `bar-yellow` ou `bar-cyan` |
| `max` | conta do máximo (o máximo inicial, quando há `levelGain`) |
| `rest` | volta ao descansar |
| `editable` | o jogador pode mudar o máximo |
| `regen` | conta recuperada por turno; `""` não recupera |
| `levelGain` | conta rolada a cada nível ganho (pode ter dado); `""` não ganha |
| `round` | `{ "max", "regen", "levelGain" }` |
| `lock` | trava ao zerar (a barra de vida não usa) |

`lock`:

| Campo | O que é |
|---|---|
| `on` | liga a trava |
| `onZero` | valor para onde a barra vai ao zerar; aceita `MAX`; `""` fica em 0 |
| `unlock` | `{ "type", "amount" }`: quando destrava |
| `regenWhileLocked` | continua recuperando enquanto travada |
| `restUnlocks` | o descanso longo destrava |
| `round` | `{ "onZero", "amount" }` |

`unlock.type`: `"valor"` (a barra chega a `amount`, ex.: `"MAX / 2"`), `"rodadas"` ou `"turnos"` (passam `amount`, contados na sessão), `"nivel"` (o personagem chega ao nível `amount`, ex.: `"NIVEL + 1"`), `"manual"` (só o mestre; `amount` `""`). O mestre sempre pode destravar à mão.

## `derived` (valores calculados)

`{ "key": "ca", "label": "Classe de Armadura", "formula": "10 + mod(DES)", "adjust": true, "round": "baixo" }`

`adjust: true` deixa o jogador somar um ajuste.

## `rolls` (rolagens que mexem em barras)

`{ "key": "cura", "label": "Cura", "formula": "2d8 + mod(SAB)", "round": "baixo", "targets": [{ "bar": "hp", "op": "somar" }] }`

Vira um botão na ficha. `bar` é a chave de uma barra; `op` é `"somar"` ou `"subtrair"`.

## `choiceRules` (bônus por escolha)

"Se o campo Raça for Yotun, ganha isto."

`{ "key": "yotun", "field": "race", "value": "Yotun", "bonuses": [{ "target": "atributo", "key": "for", "formula": "NIVEL * 5", "round": "baixo" }] }`

`field` é a chave de um item de `infoFields`; `value` é comparado sem diferenciar maiúsculas e acentos. Em cada bônus, `target` diz onde soma e `key` aponta para o item:

- `"atributo"`: no valor do atributo (chave de `attributes`);
- `"teste"`: só nas rolagens que usam o atributo (chave de `attributes`);
- `"pericia"`: numa perícia (chave de `skills`);
- `"barraMax"`: no máximo de uma barra (chave de `resources`);
- `"calculado"`: num valor calculado (chave de `derived`).

## `infoFields` (dados do personagem)

`{ "key": "race", "label": "Raça/Origem", "placeholder": "", "type": "lista", "options": ["Humano", "Yotun"] }`

`type`: `"texto"` (o jogador digita) ou `"lista"` (escolhe entre `options`).

## `abilityTypes` (tipos de habilidade)

`{ "key": "magia", "label": "Magias", "resource": "mana", "fields": "Fogo, Água" }`

`resource` é a barra gasta (ou `""`). `fields` são campos separados por vírgula; o personagem domina um e paga com `fieldDiscount`.

## `coins` e `equipmentSlots`

`{ "key": "gold", "label": "Ouro" }`

## `levelUp`

`points`: pontos de atributo por nível. `auto`: pontos automáticos no atributo inicial a cada nível (0 desliga). `die` e `hpAttribute`: formato antigo de vida por nível; deixe `0` e `""` e use `levelGain` na barra.

## `focus` (pontos de sorte)

`inspiration`: nome do ponto que dá vantagem (`""` desliga). `max`: quantos. `certainty`: nome do resultado garantido, trocado pelos pontos (`""` desliga). `certaintyValue`: quanto o dado vale.

## `special` (regra do múltiplo)

`name` (`""` desliga), `multiple` (de 2 para cima), `detail` (texto do aviso), `recover` (recupera um ponto).

## `criticals`, `conditions`, `rules`, `lore`

- `criticals`: `{ "value": 20, "title": "Acerto crítico", "detail": "" }`, um por número do dado;
- `conditions`: `{ "key": "caido", "label": "Caído", "icon": "⬇" }`;
- `rules` e `lore`: `{ "title": "Combate", "text": "Um parágrafo por linha." }`.

## Exemplo completo

```json
{
  "_meta": { "type": "system", "version": 1 },
  "system": {
    "name": "Exemplo",
    "modifier": "(VALOR - 10) / 2",
    "initiative": "1d20+DES",
    "levelUp": { "points": 0 },
    "attributes": [
      { "key": "for", "label": "FOR", "initial": 10, "core": true },
      { "key": "des", "label": "DES", "initial": 10, "core": true },
      { "key": "con", "label": "CON", "initial": 10, "core": true },
      { "key": "sab", "label": "SAB", "initial": 10, "core": true }
    ],
    "skills": [{ "key": "atletismo", "label": "Atletismo", "attribute": "for" }],
    "formulas": [{ "key": "bonusraca", "label": "BONUS_RACA", "formula": "NIVEL * 5" }],
    "resources": [
      { "key": "hp", "label": "PV", "color": "bar-red", "max": "8 + mod(CON)", "levelGain": "1d8 + mod(CON)" },
      {
        "key": "mana",
        "label": "Mana",
        "color": "bar-blue",
        "max": "NIVEL * 4",
        "lock": { "on": true, "unlock": { "type": "rodadas", "amount": "3" } }
      }
    ],
    "derived": [{ "key": "ca", "label": "Defesa", "formula": "10 + mod(DES)", "adjust": true }],
    "rolls": [{ "key": "cura", "label": "Cura", "formula": "2d8 + mod(SAB)", "targets": [{ "bar": "hp", "op": "somar" }] }],
    "abilityTypes": [{ "key": "magia", "label": "Magias", "resource": "mana" }],
    "infoFields": [{ "key": "race", "label": "Raça", "type": "lista", "options": ["Humano", "Yotun"] }],
    "choiceRules": [
      { "key": "yotun", "field": "race", "value": "Yotun", "bonuses": [{ "target": "atributo", "key": "for", "formula": "BONUS_RACA" }] }
    ]
  }
}
```
