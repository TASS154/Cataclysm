import React, { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { subscribeFeedback, getFeedback, dismissToast, closeDialog } from "./feedback";
import "./feedback.css";

function Dialog({ dialog }) {
  const ref = useRef(null);
  const [values, setValues] = useState(() =>
    Object.fromEntries((dialog.fields || []).map((f) => [f.name, f.defaultValue ?? ""]))
  );

  useEffect(() => {
    // <dialog> nativo: prende o foco e fecha com Esc.
    ref.current?.showModal();
  }, []);

  const submit = (e) => {
    e.preventDefault();
    closeDialog(values);
  };

  return (
    <dialog
      ref={ref}
      className="ui-dialog"
      aria-labelledby="ui-dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        closeDialog(null);
      }}
      onClick={(e) => e.target === ref.current && closeDialog(null)}
    >
      <form className="ui-dialog-body" onSubmit={submit}>
        <h3 id="ui-dialog-title">{dialog.title}</h3>
        {dialog.message && <p className="ui-dialog-message">{dialog.message}</p>}
        {(dialog.fields || []).map((f, i) => (
          <label key={f.name} className="ui-dialog-field">
            <span>{f.label}</span>
            {f.options ? (
              <select
                className="input-login"
                value={values[f.name]}
                onChange={(e) => setValues((v) => ({ ...v, [f.name]: e.target.value }))}
              >
                {f.options.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            ) : (
              <input
                className="input-login"
                type={f.type || "text"}
                required={f.required}
                min={f.min}
                placeholder={f.placeholder}
                autoFocus={i === 0}
                value={values[f.name]}
                onChange={(e) => setValues((v) => ({ ...v, [f.name]: e.target.value }))}
              />
            )}
          </label>
        ))}
        <div className={`ui-dialog-actions ${(dialog.choices || []).length > 1 ? "ui-dialog-actions--stack" : ""}`}>
          {dialog.fields && (
            <button type="submit" className="btn-primary">
              Aplicar
            </button>
          )}
          {(dialog.choices || []).map((c) => (
            <button
              key={String(c.value)}
              type="button"
              className={c.tone === "danger" ? "btn-danger" : c.tone === "outline" ? "btn-outline" : "btn-primary"}
              onClick={() => closeDialog(c.value)}
            >
              {c.label}
              {c.hint && <small>{c.hint}</small>}
            </button>
          ))}
          <button type="button" className="btn-outline" onClick={() => closeDialog(null)}>
            Cancelar
          </button>
        </div>
      </form>
    </dialog>
  );
}

export default function FeedbackHost() {
  const { toasts, dialog } = useSyncExternalStore(subscribeFeedback, getFeedback);
  return (
    <>
      <div className="ui-toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`ui-toast ui-toast--${t.type}`}>
            <span>{t.message}</span>
            {t.action && (
              <button
                type="button"
                className="ui-toast-action"
                onClick={() => {
                  dismissToast(t.id);
                  t.action.onClick();
                }}
              >
                {t.action.label}
              </button>
            )}
            <button type="button" className="ui-toast-close" onClick={() => dismissToast(t.id)} aria-label="Fechar aviso">
              ×
            </button>
          </div>
        ))}
      </div>
      {dialog && <Dialog key={dialog.id} dialog={dialog} />}
    </>
  );
}
