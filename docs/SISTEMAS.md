# Pacotes de sistema (usar o app com o seu RPG)

O conteúdo de cenário fica em **pacotes** dentro de `src/systems/`. O app lê o pacote ativo e não depende de nada específico do Cataclysm nas partes já migradas.

```
src/systems/
  index.js          registro: lista os pacotes e escolhe o ativo
  cataclysm/        pacote original (universo Rampage)
    index.js        nome, títulos e ligação com os arquivos abaixo
    lore.js         seções da lore
    rules.js        seções das regras e termos destacados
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
   - só no seu navegador (para testar): no console, `localStorage.rpgSystem = "meu-rpg"` e recarregue.

## Formato do pacote

```js
export default {
  id: "meu-rpg",                 // obrigatório, único, sem espaços
  name: "Meu RPG",               // aparece no título da aba, em "Novidades do …" e na importação de fichas
  description: "…",              // opcional
  lore: {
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

## O que já está no pacote e o que ainda não está

Esta é a **base** da modularização. Já vêm do pacote:

- nome do sistema (título da aba, "Novidades do …", texto de importação de fichas);
- página de regras (título, subtítulo, seções e destaques);
- página de lore (título, subtítulo e seções).

Ainda estão fixos no código, previstos para as próximas etapas:

- atributos, perícias, PV/PE e fórmulas da ficha (`src/components/CharacterSheet.jsx`, `src/utils/rampageRules.js`);
- inventário, habilidades e subida de nível (`Inventory.jsx`, `AbilityCard.jsx`, `LevelUpRitual.jsx`);
- efeitos de zona, mapa e rodadas (`src/utils/zoneEffects.js`, `mapAreas.js`, `roundTracker.js`);
- tema visual (`src/styles/themes.css`) e o changelog (`src/data/changelogData.js`);
- um seletor de sistema na interface.
