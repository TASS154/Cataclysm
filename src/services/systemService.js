import { collection, deleteDoc, doc, getDoc, getDocs, setDoc } from "firebase/firestore";
import { db } from "../config/firebase";
import { PACKS, activateSystem, cacheSystem, cachedSystem, system } from "../systems";

/** systems/{id}: sistema de regras criado pela tela (formato em src/systems/custom.js), com ownerUsername e updatedAt. */
const systemRef = (id) => doc(db, "systems", id);

export async function listCustomSystems() {
  const snap = await getDocs(collection(db, "systems"));
  return snap.docs.map((d) => ({ ...d.data(), id: d.id })).sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
}

export async function getCustomSystem(id) {
  const snap = await getDoc(systemRef(id));
  return snap.exists() ? { ...snap.data(), id: snap.id } : null;
}

export const newSystemId = () => `sis-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

export async function saveCustomSystem(data) {
  const { id, ...rest } = data;
  const saved = { ...rest, updatedAt: Date.now() };
  await setDoc(systemRef(id), saved);
  return { ...saved, id };
}

export const deleteCustomSystem = (id) => deleteDoc(systemRef(id));

/** Passa a usar outro sistema neste navegador. A página recarrega. */
export async function switchSystem(id) {
  if (PACKS[id]) return activateSystem(id);
  const data = await getCustomSystem(id);
  if (!data) throw new Error("Esse sistema de regras não existe mais.");
  cacheSystem(data);
  activateSystem(id);
}

/** Busca a versão nova do sistema em uso. Devolve true se ela mudou desde que a página abriu. */
export async function refreshActiveSystem() {
  if (!system.custom) return false;
  const data = await getCustomSystem(system.id);
  if (!data || data.updatedAt === cachedSystem()?.updatedAt) return false;
  cacheSystem(data);
  return true;
}
