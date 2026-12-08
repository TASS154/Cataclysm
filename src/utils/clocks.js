/** Relógios de tensão: lembretes que enchem aos poucos, guardados com os outros lembretes. */
export const CLOCK_SIZES = [4, 6, 8];
export const isClock = (reminder) => reminder?.triggerType === "clock";

/** Muda um relógio e devolve a lista nova e os que acabaram de encher. */
export function turnClocks(reminders, matches, amount) {
  const filled = [];
  const next = (reminders || []).map((r) => {
    if (!isClock(r) || !matches(r)) return r;
    const value = Math.max(0, Math.min(r.segments, (Number(r.filled) || 0) + amount));
    const clock = { ...r, filled: value, fired: value === r.segments };
    if (clock.fired && !r.fired) filled.push(clock);
    return clock;
  });
  return { reminders: next, filled };
}
