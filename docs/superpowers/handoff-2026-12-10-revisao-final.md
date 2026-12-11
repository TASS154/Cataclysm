# Handoff — revisão final do motor de regras

Para continuar a branch `motor-de-regras` sem refazer o que já foi conferido.
Worktree: `C:\Users\Thiago\Cataclysm-modular\.claude\worktrees\motor-de-regras`.
Ledger local (gitignored): `.superpowers/sdd/2026-12-10-motor-de-regras/progress.md`.

Não mesclar em `main` e não abrir pull request até o Thiago escolher. A branch foi enviada ao remoto só depois desta revisão; `main` não foi tocada.

## O que o revisor deixou em aberto

O relatório `final-fix-report.md` fechou a onda com `DONE_WITH_CONCERNS`. O ponto delicado era o M1: `mergeSheet` passou a apagar, em todo mapa aninhado, a chave que o remoto não trazia. Isso conserta o destrave (o mestre tira uma chave de `lockInfo`), mas um snapshot parcial apagaria perícia, moeda, atributo, barra ou campo do Cataclysm no outro cliente.

## Correção da sincronização

Em `src/utils/sheetSync.js`, só `lockInfo` perde chave ausente. `PRUNE_ABSENT = new Set(["lockInfo"])`. Os outros mapas de `NESTED` (`bars`, `stats`, `overheat`, `characterInfo`, `coins`, `skills`) ficam com a chave local quando o remoto não a manda.

Por que só a trava: o único apagamento intencional de subchave no app é `unlockBar` / `setLocked` / `clearReleased` / `syncOverheatFlags`. A tela não apaga perícia, moeda, atributo, barra nem overheat (overheat vai para `false`, não some). `migrateStats` conserva chave desconhecida. `buildUpdatedSheet` normaliza barras, overheat e atributos, então o snapshot que chega em `mergeSheet` já vem cheio nesses mapas. Alargar o apagamento era risco latente: um mapa parcial impediria o outro cliente de repor a chave omitida.

O destrave continua funcionando. `diffSheet` grava `lockInfo` inteiro quando uma subchave some (`removedSubkey`), então o Firestore derruba a trava velha. `overheat.<barra>` segue como patch pontilhado.

A trava que o jogador também mudou não é apagada: se a chave local difere da base, ela fica. Teste: "trava que o jogador também mudou não é apagada pelo destrave do mestre".

Teste novo: "snapshot incompleto não apaga campo do Cataclysm; só a trava some". O remoto omite `inata`, `legado`, `Furtividade`, `sp`, `age` e `overheat.inata`. Tudo isso permanece, inclusive edição local ainda não salva. HP numérico continua `90 + (80 - 100) = 70`. Só `lockInfo.inata` sai.

`npm test`: 97 passaram, 0 falharam (eram 95; +2).

## O que foi visto no navegador

Servidor: `npm run dev:local -- --port 5174 --strictPort` em http://localhost:5174/ (Vite `--mode localdb`, `VITE_BACKEND=local`, dados em `localStorage` com prefixo `rpg-local-db:`). Contas locais `mestre` / `teste` e `jogador` / `teste`.

### JSON

Na ficha Cataclysm do mestre (Kael, FIS 12): Exportar ficha mostrou o JSON (`_meta.app` cataclysm, `type` character, `systemId` cataclysm, `version` 1, `stats.fis` 12). Baixar JSON gerou `Kael-Cataclysm.json`. O mesmo JSON, com o nome trocado para "Kael importado" e sem `id`, foi colado em Importar. A lista ficou com Kael e Kael importado, os dois Nível 3, FIS 12. A ficha importada abriu.

### Rodadas

Sessão `292mfhdzub`, um participante (Nova ficha 1, do jogador, token no mapa). Um "Próximo turno" levou a ordem de Rodada 1 para Rodada 2. `roundTracker.currentRound` ficou 2, índice 0, a mesma pessoa de novo.

O tick da rodada aplicou o efeito Dreno (modo `round`, dreno 999 em `inata`). O painel registrou `Nova ficha 1 [ round ]: Dreno: -999 PE` e depois `[ turnStart ]: Regen PE/Éter`. PE foi a 0, a trava ligou (`overheat.pe` true) e a regen de início de turno somou 30. Por isso a barra apareceu 30/600 ainda travada. Isso é a ordem de `processTurnAdvance` em `src/utils/sessionCombatTick.js`: tick `round` sem regen, depois `turnStart` com regen. Não é bug da contagem.

O efeito foi gravado direto no `localStorage` da ficha (não pelo formulário de condições). O tick leu a ficha pelo backend local e aplicou o dreno, então a forma do efeito passou por `normalizeEffect`.

### Destravar

Com PE travado, o painel do mestre mostrou o botão Destravar na linha da Nova ficha 1. O clique tirou o botão. Na ficha salva, `overheat.pe` ficou `false` e `lockInfo` ficou `{}`. A barra permaneceu em 30 (destrave não enche a barra).

No Cataclysm o texto da ficha é "Overheat ativo:", não "Travada:". O botão Destravar do mestre também aparece nas barras do Cataclysm. Isso foi decisão da onda de correção; não reverter.

### Travada e limite de 100 dados

Sistema custom `sis-teste`, nome "Mesa teste", dono `mestre`, modelo d20 com trava manual em Mana e rolagem de ficha Tempestade = `101d6` subtraindo de Mana. O documento foi colocado em `rpg-local-db:systems/sis-teste` e ativado pelo botão Usar da tela de sistemas (a página recarregou; `rpgSystem` = `sis-teste`). O editor visual desse sistema não foi percorrido de novo; o que foi conferido é a ficha renderizada.

Ficha Nova ficha 2, Nível 1, Mana 4/4. O botão Tempestade na ficha:

- toast "Limite de 100 dados." (`DICE_CAP_TEXT` em `src/utils/rampageRules.js`, disparado em `rollFromSheetButton` quando `session.capped`);
- texto "Travada: Mana" (`system.custom ? "Travada" : "Overheat ativo"` em `CharacterSheet.jsx`);
- Mana 0, `overheat.mana` true, `lockInfo.mana` preenchido (`roundsLeft` null, destrave manual).

O dado genérico do painel (Rolar 1d20) não mostra esse aviso. O aviso de 100 dados sai na rolagem da ficha e no ganho de nível (`LevelUpRitual.jsx`). O ganho de nível com mais de 100 dados não foi clicado; a rolagem da ficha foi.

## Decisões que não devem ser desfeitas

- "Até o nível" congela o alvo na hora da trava (`lockInfo.level`). `NIVEL + 1` significa o próximo nível, não uma conta refeita a cada nível.
- Rolagem da ficha não anima dado 3D. O histórico mostra o total e as faces, no estilo "Cura (5+1)".
- Destravar do mestre também aparece nas barras do Cataclysm.
- Digitar 0 na barra não trava. A trava liga quando a barra chega a 0 por habilidade, efeito, zona ou rolagem, igual ao Cataclysm. A spec não manda mudar isso. Perguntar ao Thiago antes de alterar.
- Adiados de propósito: velocidade da ficha com muitos bônus (M11) e o "Subiu" dentro da janela de subir de nível (M5).

## O que não fazer agora

- Não mesclar `motor-de-regras` em `main`.
- Não abrir pull request.
- Não alargar de novo o apagamento de chaves para `bars`, `stats`, `skills`, `coins`, `characterInfo` ou `overheat`.
- Não tratar PE 30 depois do dreno de 999 como falha: a regen de `turnStart` roda depois do tick da rodada.
- Dados locais desta verificação (Kael, Kael importado, sessão `292mfhdzub`, sistema `sis-teste`, contas mestre/jogador) estão só no `localStorage` deste navegador. Não entram no commit.

## Estado do git na hora deste texto

A correção de `sheetSync.js`, os dois testes e este arquivo são o diff a commitar em `motor-de-regras`. `main` local segue `origin/main`. Antes desta revisão a branch existia só neste worktree (18 commits à frente de `origin/main`, ponta `a784814f`).
