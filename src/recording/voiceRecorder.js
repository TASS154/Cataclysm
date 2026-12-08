const CHUNK_MS = 60000;
const BITRATE = 24000;
const RETRY_MS = 5000;
const SLICE_MS = 5000;
/** Sem áudio novo por este tempo, o aparelho suspendeu a gravação. */
const STALL_MS = 15000;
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
 * `upload(início, dados)` é repetido até dar certo; um erro com `closed` quer dizer que a faixa já foi encerrada.
 *
 * Em segundo plano o navegador atrasa os relógios da página. Por isso a troca de trecho também acontece
 * quando chega áudio do microfone, que não é atrasado.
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
    this.lost = false; // algum trecho chegou depois de o mestre fechar a gravação
    this.done = new Promise((resolve) => (this.finish = resolve));
  }

  start() {
    this.next();
  }

  next() {
    if (this.stopped || this.stream.getAudioTracks()[0]?.readyState === "ended") return;
    const recorder = new MediaRecorder(this.stream, { ...(this.mimeType ? { mimeType: this.mimeType } : {}), audioBitsPerSecond: BITRATE });
    const at = Date.now();
    const parts = [];
    this.startedAt = at;
    this.lastData = at;
    recorder.ondataavailable = (e) => {
      if (e.data.size) parts.push(e.data);
      if (recorder !== this.current || this.stopped) return;
      const now = Date.now();
      const paused = now - this.lastData > STALL_MS;
      this.lastData = now;
      // Depois de uma pausa, um trecho novo mantém esta voz no tempo certo em relação às outras.
      if (recorder.state === "recording" && (paused || now - at >= this.chunkMs)) this.next();
    };
    recorder.onstop = () => {
      if (parts.length) this.enqueue(at, new Blob(parts, { type: recorder.mimeType }));
      else this.checkDone();
    };
    recorder.start(SLICE_MS);
    const previous = this.current;
    this.current = recorder;
    // O novo já está gravando quando o anterior para: nada se perde na troca.
    if (previous?.state === "recording") previous.stop();
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.next(), this.chunkMs + 2 * SLICE_MS);
  }

  /** Fecha o trecho atual e o envia já. Usado quando a página sai da frente, pois o celular pode encerrá-la. */
  cut() {
    if (this.current?.state === "recording" && Date.now() - this.startedAt > 2000) this.next();
  }

  /** O microfone caiu ou o aparelho parou de entregar áudio. */
  isStalled() {
    return this.current?.state !== "recording" || Date.now() - this.lastData > STALL_MS;
  }

  /** Continua a mesma gravação com o microfone reaberto. */
  resume(stream) {
    const old = this.stream;
    this.stream = stream;
    this.next();
    old.getTracks().forEach((t) => t.stop());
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
        if (err.closed) {
          this.lost = true;
          this.pending -= this.queue.length;
          this.queue = [];
          break;
        }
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
