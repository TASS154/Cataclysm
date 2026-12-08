/** Silêncio sem ninguém gravando maior que isto é encurtado no arquivo final. */
const MAX_GAP_MS = 4000;

/** Todos os trechos de todas as faixas, em ordem de início. */
export const listChunks = (tracks) =>
  tracks.flatMap((t) => (t.starts || []).map((at) => ({ trackId: t.id, name: t.name, at }))).sort((a, b) => a.at - b.at);

/**
 * Soma vozes que se sobrepõem e entrega o áudio pronto aos poucos.
 * Os trechos chegam em ordem de início, então tudo antes do próximo já pode sair.
 */
export class Mixer {
  constructor(sampleRate, write) {
    this.rate = sampleRate;
    this.write = write;
    this.buffer = new Float32Array(0);
    this.written = 0; // amostras já entregues
    this.origin = null; // instante que corresponde à amostra 0
  }

  async add(at, samples) {
    if (this.origin === null) this.origin = at;
    let position = Math.round(((at - this.origin) / 1000) * this.rate);
    const end = this.written + this.buffer.length;
    const maxGap = (MAX_GAP_MS / 1000) * this.rate;
    if (position > end + maxGap) {
      this.origin += ((position - end - maxGap) / this.rate) * 1000;
      position = end + maxGap;
    }
    position = Math.max(position, this.written);
    await this.flush(position);
    const needed = position - this.written + samples.length;
    if (needed > this.buffer.length) {
      const grown = new Float32Array(needed);
      grown.set(this.buffer);
      this.buffer = grown;
    }
    const start = position - this.written;
    for (let i = 0; i < samples.length; i++) this.buffer[start + i] += samples[i];
  }

  async flush(until = this.written + this.buffer.length) {
    const count = until - this.written;
    if (count <= 0) return;
    const out = new Int16Array(count);
    const ready = Math.min(count, this.buffer.length);
    // tanh segura o volume quando várias pessoas falam juntas, sem estourar.
    for (let i = 0; i < ready; i++) out[i] = Math.tanh(this.buffer[i]) * 32767;
    this.buffer = this.buffer.slice(ready);
    this.written = until;
    await this.write(out);
  }
}
