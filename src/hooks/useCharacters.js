import { useCallback, useEffect, useRef, useState } from "react";
import { addDoc, collection, deleteDoc, doc, onSnapshot, setDoc, updateDoc } from "firebase/firestore";
import { db } from "../config/firebase";
import { buildUpdatedSheet, emptySheet, withBonusNotices } from "../utils/sheetModel";
import { diffSheet, mergeSheet, sameValue } from "../utils/sheetSync";
import { isFromActiveSystem, system } from "../systems";
import { toast, notifyError } from "../ui/feedback";

const AUTOSAVE_MS = 1200;

/** Ficha aberta ao entrar: só do sistema em uso, de preferência fora da gaveta. */
function firstSheet(list) {
  const mine = list.filter(isFromActiveSystem);
  return mine.find((c) => !c.shelved) || mine[0];
}

function announceRemoteChanges(before, after) {
  const hp = (Number(after.bars?.hp) || 0) - (Number(before.bars?.hp) || 0);
  if (hp < 0) toast(`${after.name} sofreu ${-hp} de dano.`, "error");
  if (hp > 0) toast(`${after.name} recuperou ${hp} de vida.`, "success");
  const known = new Set((before.effects || []).map((e) => String(e.id)));
  (after.effects || [])
    .filter((e) => !known.has(String(e.id)))
    .forEach((e) => toast(`Novo efeito em ${after.name}: ${e.name}`));
  const amounts = (s) => {
    const all = new Map();
    (s.inventory || []).forEach((i) => all.set(i.name, (all.get(i.name) || 0) + (Number(i.quantity) || 1)));
    system.sheet.coins.forEach((c) => all.set(c.label, Number(s.coins?.[c.key]) || 0));
    return all;
  };
  const had = amounts(before);
  const got = [...amounts(after)].map(([name, n]) => [name, n - (had.get(name) || 0)]).filter(([, n]) => n > 0);
  if (got.length) toast(`${after.name} recebeu ${got.map(([name, n]) => (n > 1 ? `${n}x ${name}` : name)).join(", ")}.`, "success");
}

/**
 * Fichas do usuário: lista em tempo real, ficha aberta e salvamento.
 *
 * A ficha aberta é salva sozinha pouco depois de cada mudança, e só com os campos
 * alterados. Mudanças feitas por outra pessoa (ex.: dano aplicado pelo mestre) entram
 * na ficha aberta sem apagar o que está sendo digitado.
 */
export function useCharacters(username) {
  const [characters, setCharacters] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState(null);
  const [sheet, setSheetState] = useState(emptySheet);
  const [saveStatus, setSaveStatus] = useState("idle");

  const sheetRef = useRef(sheet); // sempre a versão mais nova, mesmo antes do próximo render
  const baseRef = useRef(null); // última versão em comum com o banco
  const pendingSavesRef = useRef(0);
  const unconfirmedIdsRef = useRef(new Set());
  const statusTimerRef = useRef(null);
  const creatingRef = useRef(null);

  const replaceSheet = useCallback((next) => {
    sheetRef.current = typeof next === "function" ? next(sheetRef.current) : next;
    setSheetState(sheetRef.current);
  }, []);

  /**
   * Toda mudança na ficha aberta passa por aqui: o que subiu de bônus vira aviso (sem motor de regras, nada muda).
   * `quiet`: sem avisos, para um texto ainda sendo digitado (quem digita confere os avisos ao sair do campo).
   */
  const setSheet = useCallback(
    (next, { quiet = false } = {}) =>
      replaceSheet((prev) => {
        const value = typeof next === "function" ? next(prev) : next;
        return !quiet && prev?.id && prev.id === value?.id ? withBonusNotices(prev, value) : value;
      }),
    [replaceSheet]
  );

  const openSheet = useCallback(
    (data) => {
      const full = buildUpdatedSheet(data);
      baseRef.current = full;
      replaceSheet(full);
    },
    [replaceSheet]
  );

  useEffect(() => {
    baseRef.current = null;
    setCharacters([]);
    setSelectedId(null);
    replaceSheet(emptySheet);
    if (!username) return;
    setLoading(true);
    return onSnapshot(
      collection(db, "users", username, "characters"),
      { includeMetadataChanges: true },
      (snap) => {
        unconfirmedIdsRef.current = new Set(
          snap.docs.filter((d) => d.metadata.hasPendingWrites).map((d) => d.id)
        );
        const list = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
        list.sort(
          (a, b) => Number(!!b.isMain) - Number(!!a.isMain) || (b.createdAt || 0) - (a.createdAt || 0)
        );
        setCharacters(list);
        setLoading(false);
        setSelectedId((prev) => (list.some((c) => c.id === prev) ? prev : firstSheet(list)?.id ?? null));
      },
      (err) => {
        setLoading(false);
        notifyError("Não foi possível carregar as fichas: " + err.message);
      }
    );
  }, [username, replaceSheet]);

  // Abre a ficha escolhida e junta as mudanças remotas na que já está aberta.
  useEffect(() => {
    if (!selectedId) {
      if (baseRef.current) {
        baseRef.current = null;
        replaceSheet(emptySheet);
      }
      return;
    }
    const found = characters.find((c) => c.id === selectedId);
    if (!found) return;
    if (baseRef.current?.id !== selectedId) {
      openSheet(found);
      return;
    }
    if (pendingSavesRef.current > 0 || unconfirmedIdsRef.current.has(selectedId)) return;
    const remote = buildUpdatedSheet(found);
    if (sameValue(remote, baseRef.current)) return;
    const merged = mergeSheet(baseRef.current, sheetRef.current, remote);
    announceRemoteChanges(baseRef.current, remote);
    baseRef.current = remote;
    if (!sameValue(merged, sheetRef.current)) setSheet(merged);
  }, [selectedId, characters, saveStatus, openSheet, setSheet]);

  const showStatus = useCallback((status, ms) => {
    clearTimeout(statusTimerRef.current);
    setSaveStatus(status);
    if (ms) statusTimerRef.current = setTimeout(() => setSaveStatus("idle"), ms);
  }, []);

  const saveSheet = useCallback(
    async (next = sheetRef.current) => {
      const base = baseRef.current;
      // Só a ficha aberta é salva por aqui; sem ficha aberta não há o que salvar.
      if (!username || !next?.id || base?.id !== next.id) return true;
      const copy = { ...next, owner: username, name: String(next.name || "").trim() };
      const patch = diffSheet(base, copy);
      if (!Object.keys(patch).length) return true;

      pendingSavesRef.current += 1;
      showStatus("saving");
      const saved = JSON.parse(JSON.stringify(copy));
      baseRef.current = saved;
      let ok = true;
      try {
        await updateDoc(doc(db, "users", username, "characters", next.id), patch);
      } catch (err) {
        ok = false;
        console.error("save error", err);
        if (baseRef.current === saved) baseRef.current = base;
        notifyError("Erro ao salvar a ficha: " + err.message);
      }
      pendingSavesRef.current -= 1;
      if (pendingSavesRef.current === 0) showStatus(ok ? "saved" : "error", ok ? 2000 : 4000);
      return ok;
    },
    [username, showStatus]
  );

  useEffect(() => {
    const timer = setTimeout(() => saveSheet(), AUTOSAVE_MS);
    return () => clearTimeout(timer);
  }, [sheet, saveSheet]);

  useEffect(() => {
    const flush = () => document.visibilityState === "hidden" && saveSheet();
    document.addEventListener("visibilitychange", flush);
    return () => document.removeEventListener("visibilitychange", flush);
  }, [saveSheet]);

  /** Atualiza a ficha aberta e salva na hora. */
  const commitSheet = useCallback(
    (next) => {
      setSheet(next);
      return saveSheet();
    },
    [setSheet, saveSheet]
  );

  const selectCharacter = useCallback(
    (id) => {
      saveSheet();
      setSelectedId(id);
    },
    [saveSheet]
  );

  const createCharacter = useCallback(
    async (data = {}) => {
      if (creatingRef.current) return creatingRef.current; // evita ficha dupla em clique duplo
      const create = async () => {
        await saveSheet();
        const fresh = JSON.parse(
          JSON.stringify({ ...emptySheet, systemId: system.id, createdAt: Date.now(), ...data, owner: username })
        );
        delete fresh.id;
        const ref = await addDoc(collection(db, "users", username, "characters"), fresh);
        openSheet({ ...fresh, id: ref.id });
        setSelectedId(ref.id);
        return ref.id;
      };
      creatingRef.current = create().finally(() => {
        creatingRef.current = null;
      });
      return creatingRef.current;
    },
    [username, saveSheet, openSheet]
  );

  const replaceCharacter = useCallback(
    async (data) => {
      // O arquivo importado não diz se a ficha está na gaveta nem de que sistema ela é.
      const { systemId = system.id, shelved = false } = characters.find((c) => c.id === data.id) || {};
      const { id, ...rest } = JSON.parse(JSON.stringify({ ...emptySheet, systemId, shelved, ...data, owner: username }));
      await setDoc(doc(db, "users", username, "characters", id), rest);
      openSheet({ ...rest, id });
      setSelectedId(id);
    },
    [username, characters, openSheet]
  );

  /** Muda campos de uma ficha da lista, aberta ou não. */
  const patchCharacter = useCallback(
    async (id, patch) => {
      if (id === sheetRef.current.id) return commitSheet((s) => ({ ...s, ...patch }));
      return updateDoc(doc(db, "users", username, "characters", id), patch);
    },
    [username, commitSheet]
  );

  /** Apaga a ficha e devolve uma função que a restaura. */
  const deleteCharacter = useCallback(
    async (id) => {
      if (id === baseRef.current?.id) await saveSheet();
      const removed = id === sheetRef.current.id ? sheetRef.current : characters.find((c) => c.id === id);
      const ref = doc(db, "users", username, "characters", id);
      await deleteDoc(ref);
      const backup = JSON.parse(JSON.stringify(removed));
      delete backup.id;
      return () => setDoc(ref, backup);
    },
    [username, characters, saveSheet]
  );

  return {
    characters,
    loading,
    selectedId,
    selectCharacter,
    sheet,
    setSheet,
    sheetRef,
    saveSheet,
    commitSheet,
    saveStatus,
    createCharacter,
    replaceCharacter,
    deleteCharacter,
    patchCharacter,
  };
}
