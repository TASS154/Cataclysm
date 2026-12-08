/**
 * Banco local: implementa o subconjunto de "firebase/firestore" usado pelo app,
 * guardando tudo no localStorage deste navegador. Abas abertas no mesmo
 * navegador se sincronizam, então dá para testar mestre e jogador lado a lado.
 *
 * Ativado por VITE_BACKEND=local (`npm run dev:local`), via alias no vite.config.js.
 */
const PREFIX = "rpg-local-db:";
const listeners = new Set();

const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const isMap = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

export class Timestamp {
  constructor(ms) {
    this.ms = ms;
  }
  static fromMillis(ms) {
    return new Timestamp(ms);
  }
  static now() {
    return new Timestamp(Date.now());
  }
  toMillis() {
    return this.ms;
  }
  toJSON() {
    return this.ms;
  }
}

const BYTES_KEY = "__bytes";
export class Bytes {
  constructor(bytes) {
    this.bytes = bytes;
  }
  static fromUint8Array(bytes) {
    return new Bytes(bytes);
  }
  toUint8Array() {
    return this.bytes;
  }
  toJSON() {
    let text = "";
    for (let i = 0; i < this.bytes.length; i += 8192) text += String.fromCharCode(...this.bytes.subarray(i, i + 8192));
    return { [BYTES_KEY]: btoa(text) };
  }
}
const reviveBytes = (data) =>
  data &&
  Object.fromEntries(
    Object.entries(data).map(([k, v]) => [k, v?.[BYTES_KEY] ? new Bytes(Uint8Array.from(atob(v[BYTES_KEY]), (c) => c.charCodeAt(0))) : v])
  );

class ArrayUnion {
  constructor(values) {
    this.values = values;
  }
}
export const arrayUnion = (...values) => new ArrayUnion(values);

export const serverTimestamp = () => Timestamp.now();
export const getFirestore = () => ({ type: "local" });

function joinPath(base, segments) {
  const parts = [base?.path, ...segments].filter(Boolean).join("/").split("/").filter(Boolean);
  return parts.join("/");
}

const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => (b % 36).toString(36)).join("");
const docRef = (path) => ({ kind: "doc", path, id: path.split("/").pop() });

export function collection(base, ...segments) {
  const path = joinPath(base, segments);
  if (path.split("/").length % 2 === 0) throw new Error(`Caminho de coleção inválido: ${path}`);
  return { kind: "collection", path };
}

export function doc(base, ...segments) {
  const path = joinPath(base, segments);
  if (path.split("/").length % 2 === 1) throw new Error(`Caminho de documento inválido: ${path}`);
  return docRef(path);
}

/** O Firestore recusa `undefined`; repetimos a regra para achar o erro aqui também. */
function assertNoUndefined(value, at = "") {
  if (value === undefined) throw new Error(`Valor undefined em "${at}"`);
  if (value instanceof Timestamp || value instanceof Bytes) return;
  if (value && typeof value === "object") {
    Object.entries(value).forEach(([k, v]) => assertNoUndefined(v, at ? `${at}.${k}` : k));
  }
}

function read(path) {
  const raw = localStorage.getItem(PREFIX + path);
  return raw ? JSON.parse(raw) : undefined;
}

function write(path, data) {
  if (data === undefined) localStorage.removeItem(PREFIX + path);
  else localStorage.setItem(PREFIX + path, JSON.stringify(data));
  notify(path);
}

function mergeDeep(target, source) {
  const out = { ...target };
  Object.entries(source).forEach(([k, v]) => {
    out[k] = isMap(v) && isMap(out[k]) ? mergeDeep(out[k], v) : v;
  });
  return out;
}

export async function setDoc(ref, data, options = {}) {
  assertNoUndefined(data);
  const next = clone(data);
  write(ref.path, options.merge ? mergeDeep(read(ref.path) || {}, next) : next);
}

export async function addDoc(col, data) {
  const ref = docRef(`${col.path}/${newId()}`);
  await setDoc(ref, data);
  return ref;
}

export async function updateDoc(ref, patch) {
  assertNoUndefined(patch);
  const current = read(ref.path);
  if (!current) throw new Error(`No document to update: ${ref.path}`);
  Object.entries(patch).forEach(([key, raw]) => {
    const keys = key.split(".");
    let node = current;
    keys.slice(0, -1).forEach((k) => {
      if (!isMap(node[k])) node[k] = {};
      node = node[k];
    });
    const last = keys.at(-1);
    node[last] = raw instanceof ArrayUnion ? [...new Set([...(node[last] || []), ...raw.values])] : clone(raw);
  });
  write(ref.path, current);
}

export async function deleteDoc(ref) {
  write(ref.path, undefined);
}

export function writeBatch() {
  const ops = [];
  return {
    set: (ref, data, options) => ops.push(() => setDoc(ref, data, options)),
    update: (ref, data) => ops.push(() => updateDoc(ref, data)),
    delete: (ref) => ops.push(() => deleteDoc(ref)),
    commit: async () => {
      for (const op of ops) await op();
    },
  };
}

/** Sem outros aparelhos no banco local, basta ler, e gravar tudo no fim. */
export async function runTransaction(db, run) {
  const batch = writeBatch();
  const result = await run({ get: getDoc, set: batch.set, update: batch.update, delete: batch.delete });
  await batch.commit();
  return result;
}

export const where = (field, op, value) => ({ type: "where", field, op, value });
export const orderBy = (field, dir = "asc") => ({ type: "orderBy", field, dir });
export const limit = (count) => ({ type: "limit", count });
export const query = (col, ...constraints) => ({ ...col, constraints });

function docSnapshot(path) {
  const data = read(path);
  const ref = docRef(path);
  return {
    id: ref.id,
    ref,
    metadata: { hasPendingWrites: false, fromCache: false },
    exists: () => data !== undefined,
    data: () => reviveBytes(clone(data)),
  };
}

function collectionSnapshot(target) {
  const start = `${PREFIX}${target.path}/`;
  let docs = Object.keys(localStorage)
    .filter((k) => k.startsWith(start) && !k.slice(start.length).includes("/"))
    .sort()
    .map((k) => docSnapshot(k.slice(PREFIX.length)));
  (target.constraints || []).forEach((c) => {
    if (c.type === "where") {
      const test = {
        "==": (value) => value === c.value,
        "array-contains": (value) => Array.isArray(value) && value.includes(c.value),
      }[c.op];
      if (!test) throw new Error(`Operador não suportado no modo local: ${c.op}`);
      docs = docs.filter((d) => test(d.data()[c.field]));
    } else if (c.type === "orderBy") {
      const sign = c.dir === "desc" ? -1 : 1;
      docs.sort((a, b) => {
        const x = a.data()[c.field];
        const y = b.data()[c.field];
        return x === y ? 0 : x > y ? sign : -sign;
      });
    } else if (c.type === "limit") {
      docs = docs.slice(0, c.count);
    }
  });
  return { docs, empty: docs.length === 0, size: docs.length, metadata: { hasPendingWrites: false } };
}

export const getDoc = async (ref) => docSnapshot(ref.path);
export const getDocs = async (target) => collectionSnapshot(target);

export function onSnapshot(target, ...args) {
  const [next, onError] = typeof args[0] === "function" ? args : args.slice(1);
  let queued = false;
  const listener = {
    active: true,
    matches: (path) =>
      target.kind === "doc" ? path === target.path : path.slice(0, path.lastIndexOf("/")) === target.path,
    emit: () => {
      if (queued) return;
      queued = true;
      queueMicrotask(() => {
        queued = false;
        if (!listener.active) return;
        try {
          next(target.kind === "doc" ? docSnapshot(target.path) : collectionSnapshot(target));
        } catch (err) {
          if (onError) onError(err);
          else throw err;
        }
      });
    },
  };
  listeners.add(listener);
  listener.emit();
  return () => {
    listener.active = false;
    listeners.delete(listener);
  };
}

function notify(path) {
  listeners.forEach((l) => l.matches(path) && l.emit());
}

if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => {
    if (e.key?.startsWith(PREFIX)) notify(e.key.slice(PREFIX.length));
  });
}
