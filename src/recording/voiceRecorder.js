const CHUNK_MS = 60000;
const BITRATE = 24000;
const RETRY_MS = 5000;
const TYPES = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"];

export const canRecord = () => !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);

const toDataUrl = (blob) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

/**
 * Grava o microfone em trechos de um minuto, cada um um arquivo completo.
 * Assim uma queda perde no máximo um minuto, e juntar horas de áudio não exige carregar tudo na memória.
 * `upload(início, dados)` é repetido até dar certo.
 */
export class VoiceRecorder {
  constructor({ stream, upload, chunkMs = CHUNK_MS }) {
    this.stream = stream;
    this.upload = upload;
    this.chunkMs = chunkMs;
    this.mimeType = TYPES.find((t) => MediaRecorder.isTypeSupported(t)) || "";
    this.queue = [];
    this.pending = 0; // trechos ainda não salvos
    this.stopped = false;
    this.done = new Promise((resolve) => (this.finish = resolve));
  }

  start() {
    this.next();
  }

  next() {
    const recorder = new MediaRecorder(this.stream, { ...(this.mimeType ? { mimeType: this.mimeType } : {}), audioBitsPerSecond: BITRATE });
    const at = Date.now();
    const parts = [];
    recorder.ondataavailable = (e) => e.data.size && parts.push(e.data);
    recorder.onstop = () => {
      if (parts.length) this.enqueue(at, new Blob(parts, { type: recorder.mimeType }));
      else this.checkDone();
    };
    recorder.start();
    const previous = this.current;
    this.current = recorder;
    // O novo já está gravando quando o anterior para: nada se perde na troca.
    if (previous?.state === "recording") previous.stop();
    this.timer = setTimeout(() => this.next(), this.chunkMs);
  }

  stop() {
    if (this.stopped) return this.done;
    this.stopped = true;
    clearTimeout(this.timer);
    if (this.current?.state === "recording") this.current.stop();
    else this.checkDone();
    this.stream.getTracks().forEach((t) => t.stop());
    return this.done;
  }

  enqueue(at, blob) {
    this.pending += 1;
    this.queue.push({ at, blob });
    if (!this.sending) this.send();
  }

  async send() {
    this.sending = true;
    while (this.queue.length) {
      const { at, blob } = this.queue[0];
      try {
        await this.upload(at, await toDataUrl(blob));
        this.queue.shift();
        this.pending -= 1;
      } catch (err) {
        console.warn("Trecho da gravação não enviado, tentando de novo:", err);
        await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
      }
    }
    this.sending = false;
    this.checkDone();
  }

  checkDone() {
    if (this.stopped && !this.pending && this.current?.state !== "recording") this.finish();
  }
}
