import { addDoc, collection, deleteDoc, doc, getDocs, onSnapshot, updateDoc } from "firebase/firestore";
import { db } from "../config/firebase";
import { startTrack } from "../utils/scenes";
import { notifyError, openDialog } from "../ui/feedback";
import { updateSession } from "./sessionService";

/**
 * Apresentações prontas do mestre, em users/{nome}/gmLibrary/default/presentations:
 * { name, subtitle, imageId, soundId, soundMode: "track" | "once", color, seconds, sheetId }
 */
const col = (username) => collection(db, "users", username, "gmLibrary", "default", "presentations");

export const normalizePresentation = (p = {}) => ({
  name: String(p.name || "").trim().slice(0, 80),
  subtitle: String(p.subtitle || "").trim().slice(0, 120),
  imageId: p.imageId || "",
  soundId: p.soundId || "",
  soundMode: p.soundMode === "once" ? "once" : "track",
  color: /^#[0-9a-f]{6}$/i.test(p.color) ? p.color : "#b4483a",
  seconds: Math.max(4, Math.min(30, Number(p.seconds) || 8)),
  sheetId: p.sheetId || "", // criatura do bestiário que usa esta apresentação
});

export const subscribePresentations = (username, callback) =>
  onSnapshot(
    col(username),
    (snap) => callback(snap.docs.map((d) => ({ ...d.data(), id: d.id })).sort((a, b) => a.name.localeCompare(b.name))),
    (err) => console.error("subscribePresentations", err)
  );

export const savePresentation = (username, { id, ...data }) =>
  id ? updateDoc(doc(col(username), id), normalizePresentation(data)) : addDoc(col(username), normalizePresentation(data));

export const deletePresentation = (username, id) => deleteDoc(doc(col(username), id));

/** Mostra a apresentação para a mesa. `image` é o endereço usado quando não há imagem da biblioteca. */
export function playPresentation(session, presentation, image = "") {
  const p = normalizePresentation(presentation);
  return updateSession(session.id, {
    presentation: { name: p.name, subtitle: p.subtitle, imageId: p.imageId, image: p.imageId ? "" : image, color: p.color, seconds: p.seconds, at: Date.now() },
    ...(p.soundId && p.soundMode === "track" ? { music: startTrack(p.soundId, "loop", session.music) } : {}),
    ...(p.soundId && p.soundMode === "once" ? { soundEffect: { soundId: p.soundId, at: Date.now() } } : {}),
  });
}

/** "Apresentar" no token: usa o pacote ligado à criatura, ou pergunta qual. */
export async function presentToken(session, token) {
  try {
    const packs = (await getDocs(col(session.gmUsername))).docs.map((d) => ({ ...d.data(), id: d.id }));
    const plain = { name: token.characterName, color: token.color };
    let pack = packs.find((p) => p.sheetId && p.sheetId === token.sheetId) || (packs.length ? null : plain);
    if (!pack) {
      const answer = await openDialog({
        title: `Apresentar ${token.characterName}`,
        fields: [
          {
            name: "pack",
            label: "Como",
            defaultValue: "",
            options: [{ value: "", label: "Só com o nome e a imagem do token" }, ...packs.map((p) => ({ value: p.id, label: `Pacote: ${p.name}` }))],
          },
        ],
      });
      if (!answer) return;
      pack = packs.find((p) => p.id === answer.pack) || plain;
    }
    await playPresentation(session, pack, token.image || "");
  } catch (err) {
    notifyError("Não foi possível apresentar: " + err.message);
  }
}
