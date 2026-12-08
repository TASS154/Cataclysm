import { updateSession } from "./sessionService";
import { confirmDialog, notifyError, toast } from "../ui/feedback";

/** Pede uma pausa sem identificar quem pediu: só a hora é gravada. */
export async function requestPause(sessionId) {
  const ok = await confirmDialog("Pedir uma pausa na cena?", {
    message: "Só o mestre recebe o aviso, e ele não mostra quem pediu. Você não precisa explicar.",
    confirmLabel: "Pedir pausa",
  });
  if (!ok) return;
  try {
    await updateSession(sessionId, { pauseRequest: { at: Date.now() } });
    toast("Pedido enviado, sem o seu nome.", "success");
  } catch (err) {
    notifyError("Não foi possível pedir a pausa: " + err.message);
  }
}
