import {
  REGEN_RESOURCES,
  applyTurnRegen,
  tickEffects,
  tickLocks,
  normalizeEffect,
  resourceName,
} from "./rampageRules";
import { advanceTurn, getCurrentParticipant, normalizeRoundTracker } from "./roundTracker";
import { fetchCharacterSheet, writeCharacterSheet } from "../services/characterPatchService";
import { isNpcToken } from "../services/combatActions";
import { logSessionEvent } from "../services/sessionRollService";
import { updateToken } from "../services/sessionService";
import { canUseKakaRays, decayRaysOnRound } from "./userPersonalizations";

/**
 * Resolve personagem da entrada da iniciativa a partir dos tokens.
 */
export function resolveParticipantCharacter(participant, tokens, gmUsername) {
  if (!participant) return null;
  if (participant.ownerUsername && participant.ownerUsername !== gmUsername) {
    const token = (tokens || []).find(
      (t) => t.ownerUsername === participant.ownerUsername && t.characterId
    );
    return {
      ownerUsername: participant.ownerUsername,
      characterId: token?.characterId || participant.characterId || null,
      tokenId: token?.id || null,
      label: participant.label,
    };
  }
  // Personagem do mestre com ficha própria conta como os outros; criatura sem ficha usa o token.
  const token = (tokens || []).find((t) => t.id === participant.tokenId);
  const hasSheet = token && !isNpcToken(token);
  return {
    ownerUsername: hasSheet ? token.ownerUsername : null,
    characterId: hasSheet ? token.characterId : null,
    tokenId: participant.tokenId || null,
    label: participant.label,
  };
}

/** Passa os efeitos de uma criatura sem ficha: vida e efeitos ficam no token. */
async function tickNpc(session, tokens, target, mode) {
  const token = (tokens || []).find((t) => t.id === target?.tokenId);
  if (!token || !isNpcToken(token) || !token.effects?.length) return null;
  const before = Number(token.hp) || 0;
  const { sheet, log } = tickEffects({ bars: { hp: before, maxHp: token.maxHp || 0 }, effects: token.effects }, mode);
  const hp = Number(sheet.bars.hp) || 0;
  // O mesmo token pode passar por dois momentos neste avanço.
  token.hp = hp;
  token.effects = sheet.effects || [];
  await updateToken(session.id, token.id, { hp, effects: token.effects });
  if (before > 0 && hp === 0) logSessionEvent(session.id, "down", `${token.characterName} caiu.`);
  return log.length ? { who: target.label, logs: log, kind: mode } : null;
}

async function applyTickModes(sheet, modes, withRegen) {
  let s = sheet;
  const logs = [];
  if (withRegen && REGEN_RESOURCES.length) {
    s = applyTurnRegen(s);
    logs.push(`Regen ${REGEN_RESOURCES.map(resourceName).join("/")}`);
  }
  for (const mode of modes) {
    const result = tickEffects(s, mode);
    s = result.sheet;
    logs.push(...result.log);
    const locks = tickLocks(s, mode);
    s = locks.sheet;
    logs.push(...locks.log);
  }
  return { sheet: s, logs };
}

/**
 * Processa avanço de turno: turnEnd do anterior, turnStart (+regen) do novo,
 * e ticks `round` quando a rodada muda.
 */
export async function processTurnAdvance({ session, tokens: liveTokens, direction = 1 }) {
  const tokens = (liveTokens || []).map((t) => ({ ...t }));
  const gmUsername = session?.gmUsername;
  const before = normalizeRoundTracker(session?.roundTracker);
  const leaving = getCurrentParticipant(before);
  const after = advanceTurn(before, direction);
  const entering = getCurrentParticipant(after);
  const wrappedRound =
    direction > 0 &&
    after.currentRound > before.currentRound;

  const combatLogs = [];

  const leaveTarget = resolveParticipantCharacter(leaving, tokens, gmUsername);
  if (leaveTarget?.ownerUsername && leaveTarget.characterId && direction > 0) {
    const sheet = await fetchCharacterSheet(leaveTarget.ownerUsername, leaveTarget.characterId);
    if (sheet) {
      const { sheet: next, logs } = await applyTickModes(sheet, ["turnEnd"], false);
      await writeCharacterSheet(leaveTarget.ownerUsername, leaveTarget.characterId, next);
      if (logs.length) combatLogs.push({ who: leaveTarget.label, logs, kind: "turnEnd" });
    }
  }

  const tickNpcs = async (targets, mode) => {
    if (direction <= 0) return;
    for (const target of targets) {
      const log = await tickNpc(session, tokens, target, mode);
      if (log) combatLogs.push(log);
    }
  };
  await tickNpcs([leaveTarget], "turnEnd");

  if (wrappedRound && direction > 0) {
    const seen = new Set();
    const processRoundForTarget = async (target) => {
      if (!target?.ownerUsername || !target.characterId) return;
      const key = `${target.ownerUsername}/${target.characterId}`;
      if (seen.has(key)) return;
      seen.add(key);
      let sheet = await fetchCharacterSheet(target.ownerUsername, target.characterId);
      if (!sheet) return;
      const { sheet: next, logs } = await applyTickModes(sheet, ["round"], false);
      sheet = next;
      if (canUseKakaRays(target.ownerUsername, sheet)) {
        const decayed = decayRaysOnRound(sheet);
        if (decayed.changed) {
          sheet = decayed.sheet;
          logs.push("Raios −1 (rodada)");
        }
      }
      await writeCharacterSheet(target.ownerUsername, target.characterId, sheet);
      if (logs.length) combatLogs.push({ who: target.label, logs, kind: "round" });
    };

    for (const p of after.turnOrder) {
      await processRoundForTarget(resolveParticipantCharacter(p, tokens, gmUsername));
    }
    await tickNpcs(after.turnOrder.map((p) => resolveParticipantCharacter(p, tokens, gmUsername)), "round");
    // Garante decay do Kaká mesmo se ainda não estiver na ordem de turno
    for (const token of tokens || []) {
      if (!token?.ownerUsername || !token.characterId) continue;
      if (token.ownerUsername === gmUsername) continue;
      await processRoundForTarget({
        ownerUsername: token.ownerUsername,
        characterId: token.characterId,
        label: token.characterName || token.ownerUsername,
      });
    }
  }

  const enterTarget = resolveParticipantCharacter(entering, tokens, gmUsername);
  if (enterTarget?.ownerUsername && enterTarget.characterId && direction > 0) {
    const sheet = await fetchCharacterSheet(enterTarget.ownerUsername, enterTarget.characterId);
    if (sheet) {
      const { sheet: next, logs } = await applyTickModes(sheet, ["turnStart"], true);
      await writeCharacterSheet(enterTarget.ownerUsername, enterTarget.characterId, next);
      if (logs.length) combatLogs.push({ who: enterTarget.label, logs, kind: "turnStart" });
    }
  }

  await tickNpcs([enterTarget], "turnStart");

  return { tracker: after, combatLogs };
}

export function ensureEffectsNormalized(sheet) {
  if (!sheet) return sheet;
  return {
    ...sheet,
    effects: (sheet.effects || []).map((e) => normalizeEffect(e)),
  };
}
