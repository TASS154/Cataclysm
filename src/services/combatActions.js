import { fetchCharacterSheet, writeCharacterSheet } from "./characterPatchService";
import { updateToken } from "./sessionService";
import { logSessionEvent } from "./sessionRollService";
import { RESOURCES, normalizeEffect, resourceMax } from "../utils/rampageRules";
import { openDialog } from "../ui/feedback";

const HP = RESOURCES.find((r) => r.key === "hp");

/** Token sem ficha viva: vida e efeitos ficam no próprio token. */
export const isNpcToken = (token) => !token?.characterId || String(token.characterId).startsWith("npc-");

const copy = (value) => JSON.parse(JSON.stringify(value));

function changedHp(current, max, amount) {
  const next = current - amount;
  // Cura não passa do máximo, mas não tira vida extra que o personagem já tinha.
  return Math.max(0, amount < 0 ? Math.min(next, Math.max(current, max)) : next);
}

function reportFall(sessionId, name, before, after) {
  if (before > 0 && after === 0) logSessionEvent(sessionId, "down", `${name} caiu.`);
}

/** Aplica dano (positivo) ou cura (negativo) em quem tem ficha. */
export async function changeSheetHp(sessionId, owner, characterId, amount) {
  const sheet = await fetchCharacterSheet(owner, characterId);
  if (!sheet) throw new Error("ficha não encontrada.");
  const next = copy(sheet);
  next.bars = next.bars || {};
  const before = Number(next.bars.hp) || 0;
  next.bars.hp = changedHp(before, HP ? Number(resourceMax(HP, next)) || 0 : 0, amount);
  await writeCharacterSheet(owner, characterId, next);
  reportFall(sessionId, next.name, before, next.bars.hp);
}

/** Aplica dano (positivo) ou cura (negativo) no token, com ou sem ficha. */
export async function changeTokenHp(sessionId, token, amount) {
  if (!isNpcToken(token)) return changeSheetHp(sessionId, token.ownerUsername, token.characterId, amount);
  const before = Number(token.hp) || 0;
  const hp = changedHp(before, Number(token.maxHp) || 0, amount);
  await updateToken(sessionId, token.id, { hp });
  reportFall(sessionId, token.characterName, before, hp);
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

async function editSheetEffects(owner, characterId, edit) {
  const sheet = await fetchCharacterSheet(owner, characterId);
  if (!sheet) throw new Error("ficha não encontrada.");
  await writeCharacterSheet(owner, characterId, { ...copy(sheet), effects: edit(copy(sheet.effects || [])) });
}

export const addSheetEffect = (owner, characterId, effect) =>
  editSheetEffects(owner, characterId, (list) => [...list, effect]);

const editTokenEffects = (sessionId, token, edit) =>
  isNpcToken(token)
    ? updateToken(sessionId, token.id, { effects: edit(token.effects || []) })
    : editSheetEffects(token.ownerUsername, token.characterId, edit);

export const addTokenEffect = (sessionId, token, effect) =>
  editTokenEffects(sessionId, token, (list) => [...list, effect]);

export const removeTokenEffect = (sessionId, token, effectId) =>
  editTokenEffects(sessionId, token, (list) => list.filter((e) => String(e.id) !== String(effectId)));
