import { dropOnMap, passToSheet } from "../services/objectService";
import { logSessionEvent } from "../services/sessionRollService";
import { describeEntry, toEntry } from "../utils/loot";
import { notifyError, openDialog, toast } from "../ui/feedback";

const ON_MAP = "map:";

/**
 * Passar um item ou dinheiro da ficha aberta para outra pessoa da mesa, ou deixar no mapa.
 * Devolve a função que abre a pergunta, ou null quando não há para quem passar.
 */
export function useGiving({ sessionId, session, username, store, players, myToken }) {
  const others = players.filter((p) => p.username !== username && p.characterId);
  if (!session || !store.sheet.id || (!others.length && !myToken)) return null;

  return async (item) => {
    const sheet = store.sheetRef.current;
    const has = item.coin ? Number(sheet.coins?.[item.coin]) || 0 : Number(item.quantity) || 1;
    if (has <= 0) return notifyError(`Não há ${item.name} para passar.`);
    const askAmount = has > 1 || item.coin;
    const answer = await openDialog({
      title: `Passar ${item.name || "item"}`,
      fields: [
        {
          name: "to",
          label: "Para",
          defaultValue: others[0]?.username || ON_MAP,
          options: [
            ...others.map((p) => ({ value: p.username, label: p.name === p.username ? p.name : `${p.name} (${p.username})` })),
            ...(myToken ? [{ value: ON_MAP, label: "Deixar no mapa, perto do meu token" }] : []),
          ],
        },
        ...(askAmount ? [{ name: "quantity", label: `Quantidade (você tem ${has})`, type: "number", min: 1, required: true, defaultValue: 1 }] : []),
      ],
    });
    if (!answer) return;
    const quantity = Math.floor(Number(answer.quantity ?? 1));
    if (!(quantity >= 1 && quantity <= has)) return notifyError(`Escolha de 1 a ${has}.`);

    const entry = toEntry({ ...item, id: "", quantity });
    const target = others.find((p) => p.username === answer.to);
    try {
      if (!(await store.saveSheet())) return;
      const from = { username, characterId: sheet.id };
      if (target) await passToSheet(from, item, entry, target);
      else {
        await dropOnMap(from, item, entry, sessionId, {
          x: Math.min((session.mapWidth || 20) - 1, myToken.x + 1),
          y: myToken.y,
          mapIndex: Number(myToken.mapIndex) || 0,
        });
      }
    } catch (err) {
      return notifyError("Não foi possível passar: " + err.message);
    }

    const what = describeEntry(entry);
    const from = sheet.name || username;
    if (target) {
      toast(`${what} foi para ${target.name}.`, "success");
      logSessionEvent(sessionId, "gift", `${from} passou ${what} para ${target.name}.`, {
        roller: username,
        visibility: "targets",
        targets: [target.username],
      });
    } else {
      toast(`${what} ficou no mapa.`, "success");
      logSessionEvent(sessionId, "gift", `${from} deixou ${what} no mapa.`, { roller: username });
    }
  };
}
