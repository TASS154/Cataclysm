/** Desfazer de dano, cura e efeito. Vale para o aparelho de quem aplicou, até recarregar a página. */
import { useSyncExternalStore } from "react";

const MAX = 10;
const stacks = new Map();
const subscribers = new Set();
const emit = () => subscribers.forEach((fn) => fn());
const subscribe = (fn) => {
  subscribers.add(fn);
  return () => subscribers.delete(fn);
};

export function pushUndo(key, label, undo) {
  stacks.set(key, [...(stacks.get(key) || []), { label, undo }].slice(-MAX));
  emit();
}

/** Desfaz a última mudança do alvo. Se falhar, ela continua disponível. */
export async function undoLast(key) {
  const entry = stacks.get(key)?.at(-1);
  if (!entry) return;
  // Já sai da lista, para um clique duplo não desfazer duas vezes a mesma coisa.
  stacks.set(key, stacks.get(key).slice(0, -1));
  emit();
  try {
    await entry.undo();
  } catch (err) {
    stacks.set(key, [...(stacks.get(key) || []), entry]);
    emit();
    throw err;
  }
}

/** Última mudança que dá para desfazer no alvo, ou undefined. */
export const useUndo = (key) => useSyncExternalStore(subscribe, () => stacks.get(key)?.at(-1));
