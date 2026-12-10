# Motor de regras dos sistemas criados pela tela (etapa 1: pontos 1 a 3)

Data: 10/12/2026. Status: rascunho para aprovação.

## Intenção

Hoje o editor de sistemas (Menu › Sistemas de regras) só permite personalizar o que o Cataclysm já tem. O mestre quer criar regras que o Cataclysm não tem, e quer que **todo número possa ser uma conta**, escrita no campo ou guardada com um nome e reaproveitada.

Este documento cobre a primeira etapa: a base de contas, a vida por nível escrita à mão, as barras que travam ao zerar, as rolagens que afetam barras, e os bônus por escolha (raça, classe, origem). A segunda etapa é o **modo avançado**: um editor visual e JSON com manual completo, feito para ser entregue a uma IA. Ela ganha um documento próprio, mas o formato de dados desta etapa já foi pensado para ser o que o modo avançado vai editar.

## Objetivos

1. **Contas com dados.** `3d8 + mod(DES) + FOR`, `FORd8` (rola um d8 para cada ponto de FOR) e `mod(FOR)d8`.
2. **Fórmulas salvas.** O mestre dá nome a uma conta (`BONUS_YOTUN = NIVEL * 5`) e usa esse nome em qualquer outra.
3. **Arredondamento por campo:** para baixo (padrão de hoje), para cima ou para o mais próximo.
4. **Atributos já com bônus.** `FOR` numa conta vale base + bônus. Para tirar um bônus, escreve-se `FOR - BONUS_YOTUN`.
5. **Vida por nível escrita à mão**, rolada ao subir de nível, no lugar do menu de dados.
6. **Barras que travam ao zerar, com regras próprias de cada barra:** o que acontece ao zerar, se a barra regenera enquanto está travada, e quando destrava.
7. **Rolagens que afetam barras:** uma rolagem com nome, uma conta e as barras em que ela soma ou subtrai.
8. **Bônus por escolha:** "se o campo Raça for Yotun, ganha estes bônus". Cada bônus é uma conta e pode ir em atributo, teste de atributo, perícia, máximo de barra ou valor calculado. O campo pode ser texto livre ou lista, e quem decide é o mestre.
9. **Aviso do que subiu.** Quando um bônus muda de valor (por exemplo, ao subir de nível, `NIVEL * 5` passa de 5 para 10), o jogador vê a lista do que subiu.

## Fora desta etapa

- O modo avançado, o editor JSON e o manual (etapa 2).
- Mudar o pacote em código do Cataclysm (`src/systems/cataclysm/`). Ele continua como está.

## O que não pode acontecer

- Um sistema compartilhado rodar código. As contas continuam lidas pelo interpretador próprio (`src/systems/formula.js`), nunca executadas.
- Fichas e sistemas que já existem abrirem diferente ou perderem dados.
- Um bônus sumir sem aviso. Se uma regra cita um campo, atributo ou barra que não existe, o editor acusa ao salvar.

## Abordagens consideradas

- **A. Cada recurso com seu formato próprio.** É o mais rápido de entregar, mas cada ideia nova exigiria um formato novo, e o modo avançado não teria uma base comum.
- **B. Um motor de regras genérico (quando / se / faça), com o editor simples por cima.** Exige mais trabalho antes, mas o modo avançado depois só mostra as mesmas peças soltas.
- **C. Deixar o mestre escrever código.** Descartada: um sistema compartilhado poderia roubar a conta de quem o abrisse.

**Escolha do mestre: B, com pitadas de A.** Tudo roda sobre o motor, mas cada tipo de item guarda as configurações que só ele tem. A trava fica na própria barra, e a vida não precisa ter as mesmas opções que as outras barras. O motor lê essas configurações; o editor simples as mostra como formulários comuns.

## Desenho

### 1. Leitor de contas (`src/systems/formula.js`)

A árvore da conta ganha três coisas:

- **Dado:** `NdM`, em que N pode ser um número, um nome (`FORd8`), uma função (`mod(FOR)d8`) ou uma conta entre parênteses (`(NIVEL+1)d6`). `d8` sozinho vale `1d8`. Os lados são um número de 2 a 1000. Quando N é um nome seguido de `d<número>` grudado (`FORd8`), o leitor separa no último `d<dígitos>` e só aceita se o que sobra for um nome conhecido. Se o valor de N der menos de 1, não rola nada (vale 0). Teto de 100 dados por conta, como em `dice.js`; acima disso, a rolagem para em 100 e avisa.
- **Nomes de fórmulas salvas**, além de atributos e `NIVEL`.
- **Arredondamento:** `compileFormula(text, names, { round })`, com `"baixo"` (padrão, como hoje), `"cima"` ou `"proximo"`.

Duas formas de usar uma conta:

- **Valor** (`run`): sem dado. Serve para máximos, bônus, valores calculados e regeneração. Uma conta com dado num campo de valor é recusada pelo editor, com a mensagem "Este campo não rola dados. Use uma rolagem."
- **Rolagem** (`roll`): com dado. Devolve o total e o detalhe (cada dado, o que foi somado), para mostrar ao jogador do mesmo jeito que o rolador já mostra. Serve para a vida por nível e para as rolagens.

O validador do editor avisa quando o nome de um atributo terminar em `d` + dígitos ou puder colidir com a leitura de `NOMEdM`.

### 2. Fórmulas salvas

Nova lista `formulas: [{ key, label, formula, round }]`. `label` é a sigla usada nas contas (mesmas regras das siglas de atributo: sem espaço e sem colidir com atributo, `NIVEL`, função ou dado). Uma fórmula salva pode usar atributos, `NIVEL` e outras fórmulas salvas. O editor recusa ciclos (A usa B, B usa A). Fórmula salva é sempre **valor**, sem dado.

### 3. Valor de um atributo nas contas

`FOR` = base da ficha + modos ativos (como hoje) + bônus de regras ativas que miram o atributo FOR.

Para não entrar em ciclo, **toda conta de bônus** é calculada com os atributos **sem os bônus de regras** (base + modos), inclusive as fórmulas salvas que ela usar. Em qualquer outro lugar (máximos, calculados, rolagens, vida por nível), atributos e fórmulas salvas usam os atributos com bônus. Ex.: o bônus `FOR / 2` em RES usa a FOR sem bônus. Assim, `FOR - BONUS_YOTUN` tira exatamente o bônus quando a fórmula do bônus não lê atributos (`NIVEL * 5`). Se ela ler, o resultado pode diferir, e o manual da etapa 2 vai explicar o caso.

### 4. Bônus por escolha (raça, classe, origem)

**Campos de personagem** (`infoFields`) ganham:

- `type`: `"texto"` (padrão) ou `"lista"`;
- `options`: lista de valores, quando for lista.

Os campos "Classe" e "Raça/Origem" que a ficha já tem passam pelo mesmo mecanismo.

**Regras de escolha:** nova lista `choiceRules: [{ id, field, value, bonuses: [...] }]`.

- `field` é a chave de um campo de personagem; `value` é o valor que ativa a regra.
- A comparação ignora maiúsculas, acentos e espaços nas pontas (usa `plain`).
- Cada bônus: `{ target, key, formula, round }`, em que `target` é um destes:
  - `atributo` (soma no valor do atributo);
  - `teste` (soma em **toda rolagem que use o atributo**, mas não em máximos, calculados nem outros valores fixos). Na prática, nas rolagens o nome do atributo vale base + modos + bônus `atributo` + bônus `teste`. Isso vale para o botão de teste do atributo, os testes de perícias ligadas a ele, a iniciativa, as rolagens da ficha, a vida por nível e as fórmulas de dano das habilidades (`1d8+FOR`, lidas por `dice.js`). Também vale para a contagem de dados: `FORd8` rola um dado a mais para cada ponto de bônus `teste`. *(Decisão do mestre.)*
  - `pericia`;
  - `barraMax` (soma no máximo da barra);
  - `calculado` (soma num valor calculado).

A ficha mostra os bônus ativos e de onde vêm, por exemplo "FOR 13 (10 + 3 de Raça: Yotun)". Os bônus nunca são gravados nos valores-base: são recalculados a cada leitura, a partir da ficha. Assim, trocar de raça tira os bônus antigos e põe os novos, e a ficha "começa com" os bônus sem precisar de uma etapa de criação.

**Aviso do que subiu.** Depois de qualquer mudança que altere bônus (subir de nível, trocar o valor de um campo), o app compara os bônus antes e depois e mostra ao jogador: "Subiu: FOR +5 → +10 (Raça: Yotun)". O mesmo texto entra no resumo da subida de nível. O aviso é gravado na ficha (`pendingNotices`) e some quando o dono da ficha o fecha. Assim, se o mestre mudar a ficha com o jogador fora, o jogador vê o aviso quando abrir a ficha.

### 5. Vida por nível

Cada barra pode ter `levelGain`: uma conta de **rolagem**, opcional. A barra `hp` traz essa opção no editor simples como "Vida por nível"; nas outras barras, a opção fica disponível, mas recolhida.

- Ao subir de nível, a conta é rolada **uma vez para cada nível ganho**, com os valores finais da ficha, depois de distribuídos todos os pontos. A subida de nível continua distribuindo os pontos de todos os níveis de uma vez, como hoje. O total soma no máximo-base gravado e na barra atual, e os dados aparecem na animação da subida de nível (`LevelUpRitual`).
- **Máximo de uma barra com `levelGain`:** máximo-base gravado (`bars[maxKey]`, que começa com a conta `max` na criação e cresce com cada rolagem) + bônus `barraMax` ativos, somados na hora da leitura. Os bônus nunca são gravados no máximo-base. Por isso trocar de raça muda o máximo na hora, e desfazer a subida de nível só restaura o máximo-base. O mesmo vale para sistemas antigos com `levelUp.die`: o `maxHp` gravado é o máximo-base, e os bônus somam por cima.
- **Barra sem `levelGain`:** máximo = conta `max` + bônus `barraMax`, como hoje mais os bônus.
- `MAX` nas contas da barra é o máximo final, já com os bônus.
- Desfazer a subida de nível continua funcionando: o máximo anterior já fica guardado no histórico.
- **Compatibilidade:** sistemas com `levelUp.die` e `levelUp.hpAttribute` e sem `levelGain` mantêm o comportamento de hoje (um dado por nível e um dado por ponto ganho no atributo). O editor, ao abrir um sistema desses, mostra o equivalente em texto apenas como sugestão (`1d8` por nível), sem converter sozinho.

### 6. Barras que travam

Hoje a barra tem `lock: true|false` e sempre destrava ao recuperar metade. Passa a ter:

```
lock: {
  on: true,
  onZero: "",              // conta de valor: para onde a barra vai ao zerar ("" = fica em 0). Ex.: "MAX / 2"
  regenWhileLocked: true,  // a regeneração por turno continua enquanto travada
  unlock: { type, amount } // type: "valor" | "rodadas" | "turnos" | "nivel" | "manual"
}
```

- `valor`: destrava quando a barra chega a `amount`, uma conta que aceita `MAX` (por exemplo `MAX / 2`, o comportamento de hoje).
- `rodadas` / `turnos`: destrava depois de `amount` rodadas ou turnos do personagem. A contagem usa os mesmos momentos em que os efeitos já contam (`tickEffects`, chamado a partir de `sessionCombatTick.js`).
- `nivel`: destrava quando o personagem chega ao nível `amount`.
- `manual`: só o mestre destrava.

Em todos os tipos, o mestre pode destravar à mão. Dentro das contas da barra, `MAX` é o máximo dela.

- **Contagem:** rodadas e turnos só contam no controle de rodadas da sessão, que é onde existem. Fora de combate, a barra fica travada até outro tipo de destrave ou até o descanso longo.
- **Descanso longo:** hoje ele destrava tudo (`applyLongRest` → `clearOverheat`). A barra ganha a opção `restUnlocks` (padrão: sim), para o mestre poder impedir isso.
- **`valor`:** só é conferido depois de aplicado o `onZero`, nas mudanças seguintes da barra. Se `onZero` já deixar a barra no valor de destrave, o editor avisa que ela destravaria na primeira mudança. O editor também avisa quando `valor` vem com `regenWhileLocked: false` e sem rolagem que some na barra, porque aí só o mestre destrava.
- **Tokens de NPC** não têm as barras do sistema e ficam de fora desta etapa.

**Na ficha:** além de `overheat[chave]`, já gravado hoje, a ficha passa a gravar `lockInfo[chave] = { at, roundsLeft, turnsLeft }`, para a contagem sobreviver a recarregar a página. Uma barra travada não pode ser gasta, como já acontece (`canSpendResource`). Um `lock: true` antigo é lido como `{ on: true, onZero: "", regenWhileLocked: true, unlock: { type: "valor", amount: "MAX / 2" } }`.

### 7. Rolagens que afetam barras

Nova lista `rolls: [{ key, label, formula, round, targets: [{ bar, op }] }]`, com `op` igual a `"somar"` ou `"subtrair"`.

- Aparecem como botões na ficha.
- O resultado é limitado entre 0 e o máximo de cada barra, entra no histórico de rolagens da sessão do mesmo jeito que as outras rolagens, e respeita a trava (uma rolagem que subtrai de uma barra travada é recusada, com aviso).

### 8. Onde isso mora no motor

As peças acima são lidas por um módulo único, novo, `src/systems/engine.js`. Ele recebe o sistema e a ficha e devolve os atributos efetivos, os bônus ativos com a origem de cada um, os máximos, as travas e as rolagens. `rampageRules.js` e a ficha passam a consultar esse módulo nos sistemas criados pela tela; os pacotes em código continuam pelo caminho atual.

A forma interna é "quando / se / faça":

- bônus por escolha = **quando** sempre, **se** o campo for igual ao valor, **faça** somar a conta;
- trava = **quando** a barra zerar, **faça** travar e definir o valor; **quando** a rodada passar, **se** a contagem acabou, **faça** destravar.

O editor simples guarda as configurações em cada item (pitadas de A). O motor converte tudo para essa forma interna. Na etapa 2, o modo avançado vai expor a forma interna diretamente.

### 9. Editor simples

- Ao lado de cada campo de conta: seletor de arredondamento (↓ ↑ ≈) e verificação na hora, com o erro embaixo, como já acontece.
- **Básico:** nova seção "Fórmulas salvas".
- **Ficha:**
  - barra: "Vida por nível" (na vida) e "Ao zerar" (o que acontece, regenera ou não, quando destrava);
  - campos de personagem: tipo texto ou lista, com as opções;
  - nova seção "Rolagens".
- **Jogo:** nova seção "Bônus por escolha": escolha o campo, escreva o valor (ou escolha da lista) e adicione bônus.
- O menu "dado de vida" e o "atributo que dá vida" somem para sistemas novos.

### 10. Formato salvo e arquivos

- `fillSystem` hoje descarta o que não conhece e só sabe completar listas planas. Ele passa a conhecer as listas novas (`formulas`, `choiceRules`, `rolls`) e os objetos dentro de itens (`lock`, `bonuses`, `targets`, `options`).
- `ITEMS` e `LIMITS` ganham as entradas novas.
- O JSON baixado inclui tudo isso, e importar um sistema antigo continua funcionando.

### 11. Testes

`npm test` ganha casos para:

- dados nas contas (`FORd8`, `mod(FOR)d8`, `(NIVEL+1)d6`, contagem 0 e acima de 100) e arredondamento;
- fórmulas salvas e ciclos;
- bônus por escolha, com comparação sem maiúsculas e acentos e troca de valor;
- atributo com bônus nas contas;
- cada tipo de destrave e os momentos de contagem;
- vida por nível, com desfazer;
- rolagens em barras;
- sistemas antigos abrindo iguais (`customSystem.test.js`, `legacySheet.test.js`).

## Decisões do mestre

- Caminho B com pitadas de A.
- O campo de escolha pode ser texto ou lista, decidido pelo mestre; a comparação ignora maiúsculas.
- Tudo que é número aceita conta, escrita no campo ou salva com nome.
- `FOR` nas contas já tem os bônus; para tirar, subtrai-se a fórmula do bônus.
- `FORd8` rola um dado por ponto do atributo; `mod(FOR)d8` usa o modificador.
- Destravar pode ser por rodadas, turnos, nível ou valor, e a barra pode ir direto para um valor ao zerar.
- O jogador vê a lista do que subiu quando um bônus aumenta.
- Um bônus de "teste" de um atributo soma em toda rolagem que use esse atributo.

## Decisões minhas (para conferir)

- Contas com dado só onde algo é rolado; bônus, máximos e calculados não aceitam dado.
- `(conta)d8` também é aceito; o editor avisa se uma sigla puder colidir com `NOMEdM`.
- Comparação de escolhas também ignora acentos e espaços nas pontas.
- Bônus de atributo usam atributos sem bônus de regras, para evitar ciclos.
- Bônus são recalculados a cada leitura, nunca gravados nos valores-base.
- "Vida por nível" virou `levelGain`, disponível em qualquer barra (aberto na vida, recolhido nas outras), rolado uma vez por nível ganho, com os valores finais da ficha.
- O máximo com `levelGain` é o máximo-base gravado + bônus somados na leitura.
- `MAX` disponível nas contas de cada barra, já com os bônus.
- Contas de bônus enxergam atributos sem bônus; o resto enxerga com bônus.
- Travas por rodada ou turno só contam no controle de rodadas. O descanso longo destrava por padrão (opção por barra). Tokens de NPC ficam de fora.
- O aviso "Subiu" é gravado na ficha até o jogador fechar.
- Sistemas antigos com dado de vida mantêm o comportamento de hoje até o mestre mudar.
- Teto de 100 dados por rolagem.

## Fica a cargo de quem construir

- Nomes internos das funções e a divisão dos arquivos do editor.
- O visual exato dos seletores e do aviso "Subiu".
- Mensagens de erro, desde que no tom do app (curtas, em português, dizendo o que fazer).
