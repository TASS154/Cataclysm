import { fetchCharacterSheet, writeCharacterSheet } from "./characterPatchService";
import { getToken, updateToken } from "./sessionService";
import { deleteSessionRoll, logSessionEvent } from "./sessionRollService";
import { pushUndo } from "./undoStore";
import { RESOURCES, normalizeEffect, resourceMax } from "../utils/rampageRules";
import { openDialog } from "../ui/feedback";

const HP = RESOURCES.find((r) => r.key === "hp");

/** Token sem ficha viva: vida e efeitos ficam no próprio token. */
export const isNpcToken = (token) => !token?.characterId || String(token.characterId).startsWith("npc-");

/** Alvo no desfazer: a ficha, ou o próprio token quando não há ficha. */
export const sheetUndoKey = (owner, characterId) => `${owner}/${characterId}`;
export const tokenUndoKey = (token) => (isNpcToken(token) ? `token:${token.id}` : sheetUndoKey(token.ownerUsername, token.characterId));

const copy = (value) => JSON.parse(JSON.stringify(value));

function changedHp(current, max, amount) {
  const next = current - amount;
  // Cura não passa do máximo, mas não tira vida extra que o personagem já tinha.
  return Math.max(0, amount < 0 ? Math.min(next, Math.max(current, max)) : next);
}

/**
 * Avisa a queda e deixa a mudança pronta para desfazer. `restore(diferença)` devolve a vida:
 * soma a diferença em vez de voltar ao valor antigo, para não apagar o que veio depois.
 */
function finishHpChange(sessionId, key, name, before, after, restore) {
  if (before === after) return;
  const fall = before > 0 && after === 0 ? logSessionEvent(sessionId, "down", `${name} caiu.`) : null;
  pushUndo(key, after < before ? `${before - after} de dano` : `${after - before} de cura`, async () => {
    await restore(before - after);
    const fallId = await fall;
    if (fallId) await deleteSessionRoll(sessionId, fallId);
  });
}

async function editSheet(owner, characterId, edit) {
  const sheet = await fetchCharacterSheet(owner, characterId);
  if (!sheet) throw new Error("ficha não encontrada.");
  const next = copy(sheet);
  edit(next);
  await writeCharacterSheet(owner, characterId, next);
  return next;
}

async function freshToken(sessionId, token) {
  const found = await getToken(sessionId, token.id);
  if (!found) throw new Error("o token não está mais no mapa.");
  return found;
}

/** Aplica dano (positivo) ou cura (negativo) em quem tem ficha. */
export async function changeSheetHp(sessionId, owner, characterId, amount) {
  let before = 0;
  const next = await editSheet(owner, characterId, (s) => {
    s.bars = s.bars || {};
    before = Number(s.bars.hp) || 0;
    s.bars.hp = changedHp(before, HP ? Number(resourceMax(HP, s)) || 0 : 0, amount);
  });
  finishHpChange(sessionId, sheetUndoKey(owner, characterId), next.name, before, next.bars.hp, (diff) =>
    editSheet(owner, characterId, (s) => {
      s.bars.hp = Math.max(0, (Number(s.bars.hp) || 0) + diff);
    })
  );
}

/** Aplica dano (positivo) ou cura (negativo) no token, com ou sem ficha. */
export async function changeTokenHp(sessionId, token, amount) {
  if (!isNpcToken(token)) return changeSheetHp(sessionId, token.ownerUsername, token.characterId, amount);
  const before = Number(token.hp) || 0;
  const hp = changedHp(before, Number(token.maxHp) || 0, amount);
  await updateToken(sessionId, token.id, { hp });
  finishHpChange(sessionId, tokenUndoKey(token), token.characterName, before, hp, async (diff) => {
    const now = await freshToken(sessionId, token);
    await updateToken(sessionId, token.id, { hp: (Number(now.hp) || 0) + diff });
  });
}

/** Pergunta os dados do efeito. Devolve null se a pessoa desistir. */
export async function askEffect() {
  const form = await openDialog({
    title: "Adicionar efeito",
    fields: [
      { name: "name", label: "Nome", placeholder: "Envenenado", required: true },
      {
        name: "tickMode",
        label: "Quando age",
        defaultValue: "turnEnd",
        options: [
          { value: "turnStart", label: "Início do turno" },
          { value: "turnEnd", label: "Fim do turno" },
          { value: "round", label: "Fim da rodada" },
        ],
      },
      { name: "damage", label: "Dano por vez", type: "number", min: 0, defaultValue: 0 },
      { name: "rounds", label: "Duração (0 = até remover)", type: "number", min: 0, defaultValue: 3 },
    ],
  });
  return form && normalizeEffect({ ...form, id: Date.now() });
}

const editSheetEffects = (owner, characterId, edit) =>
  editSheet(owner, characterId, (s) => {
    s.effects = edit(s.effects || []);
  });

const without = (effectId) => (list) => list.filter((e) => String(e.id) !== String(effectId));

export async function addSheetEffect(owner, characterId, effect) {
  await editSheetEffects(owner, characterId, (list) => [...list, effect]);
  pushUndo(sheetUndoKey(owner, characterId), `efeito ${effect.name}`, () => editSheetEffects(owner, characterId, without(effect.id)));
}

const editTokenEffects = async (sessionId, token, edit) =>
  isNpcToken(token)
    ? updateToken(sessionId, token.id, { effects: edit((await freshToken(sessionId, token)).effects || []) })
    : editSheetEffects(token.ownerUsername, token.characterId, edit);

export async function addTokenEffect(sessionId, token, effect) {
  await editTokenEffects(sessionId, token, (list) => [...list, effect]);
  pushUndo(tokenUndoKey(token), `efeito ${effect.name}`, () => editTokenEffects(sessionId, token, without(effect.id)));
}

export async function removeTokenEffect(sessionId, token, effectId) {
  let removed;
  await editTokenEffects(sessionId, token, (list) => {
    removed = list.find((e) => String(e.id) === String(effectId));
    return without(effectId)(list);
  });
  if (removed) {
    pushUndo(tokenUndoKey(token), `remoção de ${removed.name}`, () => editTokenEffects(sessionId, token, (list) => [...list, removed]));
  }
}
