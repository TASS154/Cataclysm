import { turnClocks } from "../utils/clocks";
import { toast } from "../ui/feedback";

/** Rodadas e lembretes com os relógios mudados, já com o aviso dos que completaram. */
export function applyClocks(tracker, matches, amount) {
  const { reminders, filled } = turnClocks(tracker.reminders, matches, amount);
  filled.filter((c) => c.visibility !== "all").forEach((c) => toast(`⏰ ${c.text}`, "info", { duration: 12000 }));
  const loud = filled.filter((c) => c.visibility === "all");
  return {
    ...tracker,
    reminders,
    ...(loud.length ? { lastPublicReminder: { text: loud.map((c) => c.text).join(" · "), at: Date.now() } } : {}),
  };
}
