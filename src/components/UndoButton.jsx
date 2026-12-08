import React, { useState } from "react";
import { undoLast, useUndo } from "../services/undoStore";
import { notifyError } from "../ui/feedback";

/** Setinha que desfaz o último dano, cura ou efeito do alvo. Some quando não há o que desfazer. */
export default function UndoButton({ target }) {
  const last = useUndo(target);
  const [busy, setBusy] = useState(false);
  if (!last) return null;
  const undo = async () => {
    setBusy(true);
    try {
      await undoLast(target);
    } catch (err) {
      notifyError("Não foi possível desfazer: " + err.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <button type="button" className="icon-btn" disabled={busy} title={`Desfazer ${last.label}`} aria-label={`Desfazer ${last.label}`} onClick={undo}>
      ↩
    </button>
  );
}
