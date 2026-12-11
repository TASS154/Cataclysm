/**
 * Sincronização da ficha quando jogador e mestre editam ao mesmo tempo.
 *
 * - `diffSheet` gera só o que mudou, para um salvamento não desfazer o que o outro gravou.
 * - `mergeSheet` junta a versão remota com as edições locais ainda não salvas.
 *
 * `base` é sempre a última versão que os dois lados tinham em comum.
 */
// Mapas juntados chave a chave. `lockInfo` é o único em que uma chave some de propósito
// (o mestre destrava uma barra enquanto o jogador mexe em outra).
const NESTED = ["bars", "stats", "overheat", "characterInfo", "coins", "skills", "lockInfo"];
const PRUNE_ABSENT = new Set(["lockInfo"]);
// `stats` é gravado inteiro: fichas antigas têm outras chaves e não podem ficar misturadas.
const PATCH_NESTED = NESTED.filter((k) => k !== "stats");

const isMap = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

export function sameValue(a, b) {
  if (a === b) return true;
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => sameValue(v, b[i]));
  }
  if (!isMap(a) || !isMap(b)) return false;
  // A ordem das chaves muda ao passar pelo Firestore, por isso não dá para comparar o JSON.
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].every((k) => sameValue(a[k], b[k]));
}

/** Patch (aceito por updateDoc) com os campos de `next` que diferem de `base`. */
export function diffSheet(base, next) {
  const clean = JSON.parse(JSON.stringify(next));
  const patch = {};
  Object.entries(clean).forEach(([key, value]) => {
    if (key === "id" || sameValue(base?.[key], value)) return;
    const before = base?.[key];
    const removedSubkey = isMap(before) && isMap(value) && Object.keys(before).some((k) => !(k in value));
    if (PATCH_NESTED.includes(key) && isMap(before) && isMap(value) && !removedSubkey) {
      Object.entries(value).forEach(([k, v]) => {
        if (!sameValue(before[k], v)) patch[`${key}.${k}`] = v;
      });
    } else {
      patch[key] = value;
    }
  });
  return patch;
}

function mergeField(base, local, remote) {
  if (sameValue(remote, base)) return local;
  if (sameValue(local, base)) return remote;
  // Os dois mudaram o mesmo número (ex.: PV): soma as duas mudanças.
  if ([base, local, remote].every((v) => typeof v === "number")) return local + (remote - base);
  return local;
}

/** Lista em que os dois mexeram: fica a local, com o que o outro acrescentou e sem o que ele tirou. */
function mergeList(base, local, remote) {
  const minus = (list, other) => {
    const rest = [...other];
    return list.filter((item) => {
      const at = rest.findIndex((o) => sameValue(o, item));
      if (at < 0) return true;
      rest.splice(at, 1);
      return false;
    });
  };
  return [...minus(local, minus(base, remote)), ...minus(remote, base)];
}

export function mergeSheet(base, local, remote) {
  const out = { ...local };
  new Set([...Object.keys(remote), ...Object.keys(base)]).forEach((key) => {
    if (NESTED.includes(key) && isMap(remote[key]) && isMap(local[key])) {
      const b = isMap(base[key]) ? base[key] : {};
      const sub = { ...local[key] };
      Object.keys(remote[key]).forEach((k) => {
        sub[k] = mergeField(b[k], local[key][k], remote[key][k]);
      });
      // Trava: o outro lado tirou a chave e aqui ela não mudou, então sai também.
      // Nos outros mapas a chave fica. Um snapshot sem perícia, moeda, atributo, barra
      // ou campo da ficha não pode apagar o que o Cataclysm ainda tem aberto.
      if (PRUNE_ABSENT.has(key)) {
        Object.keys(b).forEach((k) => {
          if (!(k in remote[key]) && sameValue(local[key][k], b[k])) delete sub[k];
        });
      }
      out[key] = sub;
    } else if (key === "inventory" && [base, local, remote].every((s) => Array.isArray(s[key]))) {
      // O jogador pode estar mexendo no inventário quando recebe um item.
      const changed = !sameValue(remote[key], base[key]) && !sameValue(local[key], base[key]) && !sameValue(local[key], remote[key]);
      out[key] = changed ? mergeList(base[key], local[key], remote[key]) : mergeField(base[key], local[key], remote[key]);
    } else if (key in remote) {
      out[key] = mergeField(base[key], local[key], remote[key]);
    }
  });
  if (out.bars && typeof out.bars.hp === "number") out.bars.hp = Math.max(0, out.bars.hp);
  return out;
}
