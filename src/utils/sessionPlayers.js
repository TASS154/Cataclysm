import { onlineNames } from "../services/sessionService";

const hasSheet = (token) => !!token.characterId && !String(token.characterId).startsWith("npc-");

/** Jogadores da mesa, com o personagem de cada um: [{ username, name, characterId }]. */
export function sessionPlayers(session, tokens) {
  if (!session) return [];
  const here = Number(session.currentMapIndex) || 0;
  const ordered = [...tokens].sort(
    (a, b) => Number(hasSheet(b)) - Number(hasSheet(a)) || Number((b.mapIndex || 0) === here) - Number((a.mapIndex || 0) === here)
  );
  return [...new Set([...tokens.map((t) => t.ownerUsername), ...onlineNames(session)])]
    .filter((name) => name && name !== session.gmUsername)
    .map((name) => {
      const token = ordered.find((t) => t.ownerUsername === name);
      return { username: name, name: token?.characterName || name, characterId: token && hasSheet(token) ? token.characterId : "" };
    });
}
