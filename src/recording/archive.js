/**
 * Junta as vozes de uma sessão num MP3, baixa neste aparelho e guarda na conta do mestre.
 * O andamento fica aqui, fora das telas, para continuar enquanto o mestre navega pelo app.
 */
import { deleteRecording, listTracks, saveRecording } from "../services/recordingService";
import { getSession, updateSession } from "../services/sessionService";

let state = {}; // { [sessionId]: { stage: "mix" | "save", progress } }
const subscribers = new Set();
const downloaded = new Set(); // uma nova tentativa de guardar não baixa o arquivo de novo

export const subscribeArchive = (fn) => {
  subscribers.add(fn);
  return () => subscribers.delete(fn);
};
export const getArchiveState = () => state;

function report(sessionId, value) {
  state = { ...state, [sessionId]: value };
  if (!value) delete state[sessionId];
  subscribers.forEach((fn) => fn());
}

/** Identifica este navegador: quem baixa sozinho é o aparelho em que o mestre gravou. */
export function deviceId() {
  let id = localStorage.getItem("rpgDevice");
  if (!id) {
    id = Math.random().toString(36).slice(2, 12);
    localStorage.setItem("rpgDevice", id);
  }
  return id;
}

export function downloadBlob(blob, name, at) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  const date = new Date(at).toLocaleDateString("pt-BR").replaceAll("/", "-");
  link.download = `${String(name || "sessao").replace(/[^\p{L}\p{N}]+/gu, "-")}-${date}.mp3`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}

/** Com outra aba deste navegador já fazendo isto, não faz nada. */
const alone = async (name, run) =>
  navigator.locks ? navigator.locks.request(name, { ifAvailable: true }, (lock) => (lock ? run() : null)) : run();

async function clearIfEmpty(sessionId) {
  const [session, left] = await Promise.all([getSession(sessionId), listTracks(sessionId)]);
  if (session && !session.recording?.active && !left.length) await updateSession(sessionId, { recordingPending: false });
}

/**
 * @returns {Promise<null | { empty?: boolean, failed?: number }>} null se já estava em andamento
 */
export async function archiveSession(username, session) {
  if (state[session.id]) return null;
  report(session.id, { stage: "mix", progress: 0 });
  try {
    return await alone(`rpg-archive-${session.id}`, async () => {
      // Só as faixas desta hora: uma gravação iniciada no meio do processo fica para a próxima.
      const tracks = await listTracks(session.id);
      const starts = tracks.flatMap((t) => t.starts || []);
      if (!starts.length) {
        await deleteRecording(session.id, tracks);
        await clearIfEmpty(session.id);
        return { empty: true };
      }
      const { mixRecording } = await import("./mixdown");
      const { blob, failed, total, seconds } = await mixRecording(session.id, tracks, (progress) =>
        report(session.id, { stage: "mix", progress })
      );
      if (failed === total) throw new Error("este navegador não consegue ler o áudio. Abra o site no Chrome ou no Edge, no computador");

      const at = Math.min(...starts);
      const id = `${session.id}-${at}`;
      const name = session.name || "Sessão";
      if (!downloaded.has(id)) downloadBlob(blob, name, at);
      downloaded.add(id);

      const people = [...new Set(tracks.filter((t) => t.starts?.length).map((t) => t.name))];
      await saveRecording(username, id, { name, at, seconds, people, sessionId: session.id, failed }, blob, (progress) =>
        report(session.id, { stage: "save", progress })
      );
      if (!failed) {
        await deleteRecording(session.id, tracks);
        await clearIfEmpty(session.id);
        return { failed };
      }
      // As vozes separadas continuam no site, para tentar em outro navegador.
      const now = await getSession(session.id);
      if (now && !now.recording?.active) await updateSession(session.id, { recording: { ...now.recording, kept: true } });
      return { failed };
    });
  } finally {
    report(session.id, null);
  }
}
