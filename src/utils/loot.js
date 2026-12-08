/**
 * Itens que mudam de mão: objetos do mapa, baús e trocas entre jogadores.
 * Entrada: { id, name, quantity, description, tags, coin? }. Com `coin`, é dinheiro daquela moeda.
 */
import { sameValue } from "./sheetSync.js";

const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export const toEntry = (item = {}) => ({
  id: item.id || newId(),
  name: String(item.name || "").trim() || "Item",
  quantity: Math.max(1, Math.floor(Number(item.quantity)) || 1),
  description: String(item.description || ""),
  tags: Array.isArray(item.tags) ? item.tags : [],
  ...(item.coin ? { coin: item.coin } : {}),
});

export const describeEntry = (entry) =>
  entry.coin ? `${entry.quantity} de ${entry.name}` : entry.quantity > 1 ? `${entry.quantity}x ${entry.name}` : entry.name;

/** Tira uma quantidade de uma lista de entradas. `taken` é null se a entrada não estiver mais lá. */
export function takeEntry(items, id, quantity) {
  const entry = (items || []).find((i) => i.id === id);
  if (!entry) return { items: items || [], taken: null };
  const amount = Math.max(1, Math.min(entry.quantity, Math.floor(Number(quantity)) || 1));
  const rest = entry.quantity - amount;
  return {
    items: rest > 0 ? items.map((i) => (i === entry ? { ...i, quantity: rest } : i)) : items.filter((i) => i !== entry),
    taken: { ...entry, quantity: amount },
  };
}

/** As primeiras fichas guardavam cada item como texto simples. */
export const normalizeInventory = (list) =>
  (Array.isArray(list) ? list : []).map((item) =>
    typeof item === "string" ? { name: item, quantity: 1, description: "", tags: [] } : item
  );

/** Mudança (aceita por updateDoc) que coloca a entrada numa ficha. Junta com um item igual que já esteja lá. */
export function receivePatch(sheet, entry) {
  if (entry.coin) return { [`coins.${entry.coin}`]: (Number(sheet.coins?.[entry.coin]) || 0) + entry.quantity };
  const inventory = normalizeInventory(sheet.inventory);
  const item = { name: entry.name, quantity: entry.quantity, description: entry.description || "", tags: entry.tags || [] };
  const key = (i) => ({ name: i.name || "", description: i.description || "", tags: i.tags || [] });
  const same = inventory.findIndex((i) => sameValue(key(i), key(item)));
  return {
    inventory:
      same < 0
        ? [...inventory, item]
        : inventory.map((i, k) => (k === same ? { ...i, quantity: (Number(i.quantity) || 1) + item.quantity } : i)),
  };
}

/** Mudança que tira da ficha o que foi passado adiante, ou null se ela não tem mais o bastante. */
export function givePatch(sheet, item, quantity) {
  if (item.coin) {
    const has = Number(sheet.coins?.[item.coin]) || 0;
    return has < quantity ? null : { [`coins.${item.coin}`]: has - quantity };
  }
  const inventory = normalizeInventory(sheet.inventory);
  const at = inventory.findIndex((i) => sameValue(i, item));
  const has = at < 0 ? 0 : Number(inventory[at].quantity) || 1;
  if (has < quantity) return null;
  return {
    inventory:
      has === quantity ? inventory.filter((_, i) => i !== at) : inventory.map((i, k) => (k === at ? { ...i, quantity: has - quantity } : i)),
  };
}

export const canSeeObject = (object, username, isGM) => isGM || !object.hidden || (object.visibleTo || []).includes(username);

/** Os jogadores podem pegar o que há no objeto? Um baú precisa estar aberto. */
export const canTakeFrom = (object) => !object.fixed && (object.kind !== "chest" || !!object.opened);
