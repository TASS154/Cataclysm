import { Mp3Encoder } from "@breezystack/lamejs";
import { loadChunk } from "../services/recordingService";
import { Mixer, listChunks } from "./timeline";

const RATE = 24000;
const KBPS = 40;
const BLOCK = 1152 * 40;

const breathe = () => new Promise((resolve) => setTimeout(resolve));

/**
 * Baixa os trechos de todos, junta as vozes no tempo certo e devolve um MP3 só.
 * @returns {Promise<{ blob: Blob, failed: number, total: number, seconds: number }>}
 */
export async function mixRecording(sessionId, tracks, onProgress) {
  const chunks = listChunks(tracks);
  const encoder = new Mp3Encoder(1, RATE, KBPS);
  const parts = [];
  const push = (bytes) => bytes.length && parts.push(new Uint8Array(bytes));
  const mixer = new Mixer(RATE, async (samples) => {
    for (let i = 0; i < samples.length; i += BLOCK) {
      push(encoder.encodeBuffer(samples.subarray(i, i + BLOCK)));
      await breathe(); // deixa a página responder
    }
  });
  // Este contexto já entrega o áudio na taxa do arquivo final.
  const decoder = new OfflineAudioContext(1, 1, RATE);

  let failed = 0;
  for (const [i, chunk] of chunks.entries()) {
    onProgress?.(i / chunks.length);
    const data = await loadChunk(sessionId, chunk.trackId, chunk.at);
    try {
      const bytes = await (await fetch(data)).arrayBuffer();
      const audio = await decoder.decodeAudioData(bytes);
      await mixer.add(chunk.at, audio.getChannelData(0));
    } catch (err) {
      console.error(`Trecho de ${chunk.name} não pôde ser lido:`, err);
      failed += 1;
    }
  }
  await mixer.flush();
  push(encoder.flush());
  return { blob: new Blob(parts, { type: "audio/mpeg" }), failed, total: chunks.length, seconds: Math.round(mixer.written / RATE) };
}
