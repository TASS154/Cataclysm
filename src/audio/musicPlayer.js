const FADE_MS = 2500;
const STEP_MS = 50;

/** Toca uma trilha por vez, com passagem suave de uma para a outra. */
export class MusicPlayer {
  constructor({ onEnded, onBlocked }) {
    this.onEnded = onEnded;
    this.onBlocked = onBlocked;
    this.decks = []; // { audio, key, level, target }
    this.volume = 1;
    this.timer = null;
  }

  /** `track`: { key, url, loop, startedAt } ou null para silenciar. */
  play(track) {
    const current = this.decks.find((d) => d.target === 1);
    if (track && current?.key === track.key) {
      current.audio.loop = track.loop;
      return;
    }
    this.decks.forEach((d) => (d.target = 0));
    if (track) this.start(track);
    this.run();
  }

  start({ key, url, loop, startedAt }) {
    const audio = new Audio();
    audio.preload = "auto";
    audio.loop = loop;
    audio.volume = 0;
    const deck = { audio, key, level: 0, target: 1 };
    audio.addEventListener("loadedmetadata", () => {
      // Quem entra no meio ouve o mesmo trecho que a mesa.
      const elapsed = (Date.now() - startedAt) / 1000;
      if (!Number.isFinite(audio.duration) || elapsed < 3) return;
      if (audio.loop) audio.currentTime = elapsed % audio.duration;
      else if (elapsed < audio.duration) audio.currentTime = elapsed;
      else {
        this.drop(deck);
        this.onEnded?.(key);
      }
    });
    audio.addEventListener("ended", () => {
      if (deck.target === 1) this.onEnded?.(key);
    });
    audio.src = url;
    this.decks.push(deck);
    this.tryPlay(deck);
  }

  tryPlay(deck) {
    deck.audio.play().catch((err) => {
      if (err.name === "NotAllowedError") this.onBlocked?.(true);
      else if (err.name !== "AbortError") console.warn("Trilha não tocou:", err);
    });
  }

  /** Chamado por um clique, quando o navegador tinha bloqueado o som. */
  unblock() {
    this.onBlocked?.(false);
    this.decks.filter((d) => d.target === 1).forEach((d) => this.tryPlay(d));
  }

  setVolume(volume) {
    this.volume = Math.max(0, Math.min(1, volume));
    this.decks.forEach((d) => (d.audio.volume = d.level * this.volume));
  }

  run() {
    if (this.timer) return;
    this.timer = setInterval(() => {
      const step = STEP_MS / FADE_MS;
      this.decks.slice().forEach((d) => {
        d.level = d.target ? Math.min(1, d.level + step) : Math.max(0, d.level - step);
        d.audio.volume = d.level * this.volume;
        if (!d.target && d.level === 0) this.drop(d);
      });
      if (this.decks.every((d) => d.level === d.target)) {
        clearInterval(this.timer);
        this.timer = null;
      }
    }, STEP_MS);
  }

  drop(deck) {
    deck.audio.pause();
    deck.audio.removeAttribute("src");
    deck.audio.load();
    this.decks = this.decks.filter((d) => d !== deck);
  }

  destroy() {
    clearInterval(this.timer);
    this.timer = null;
    this.decks.slice().forEach((d) => this.drop(d));
  }
}
