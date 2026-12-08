/** Avisos sonoros curtos, gerados na hora (sem arquivo para baixar). */
let context = null;

function getContext() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!context && Ctx) context = new Ctx();
  return context;
}

// O navegador só libera som depois de um toque ou tecla.
if (typeof window !== "undefined") {
  const unlock = () => getContext()?.resume().catch(() => {});
  window.addEventListener("pointerdown", unlock, { once: true });
  window.addEventListener("keydown", unlock, { once: true });
}

const TUNES = {
  turn: [659, 880],
  request: [587, 587],
  pause: [440, 349],
};

/** @param {"turn"|"request"|"pause"} name */
export function chime(name) {
  const ctx = getContext();
  if (!ctx || ctx.state !== "running") return;
  TUNES[name].forEach((frequency, i) => {
    const start = ctx.currentTime + i * 0.17;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.22, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.45);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.5);
  });
}
