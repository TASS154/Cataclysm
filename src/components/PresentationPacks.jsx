import React, { useEffect, useRef, useState } from "react";
import { ImageField } from "./LibraryImage";
import { useGmLibrary } from "../hooks/useGmLibrary";
import { deletePresentation, normalizePresentation, playPresentation, savePresentation, subscribePresentations } from "../services/presentationService";
import { confirmDialog, notifyError } from "../ui/feedback";

function PackEditor({ username, draft, creatures, onClose }) {
  const ref = useRef(null);
  const { sounds } = useGmLibrary(username);
  const [pack, setPack] = useState(() => ({ ...normalizePresentation(draft), ...(draft.id ? { id: draft.id } : {}) }));
  const [busy, setBusy] = useState(false);
  useEffect(() => ref.current?.showModal(), []);
  const set = (patch) => setPack((p) => ({ ...p, ...patch }));

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await savePresentation(username, pack);
      onClose();
    } catch (err) {
      notifyError("Não foi possível salvar: " + err.message);
      setBusy(false);
    }
  };

  return (
    <dialog
      ref={ref}
      className="ui-dialog"
      aria-labelledby="pack-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <form className="ui-dialog-body" onSubmit={save}>
        <h3 id="pack-title">Apresentação</h3>
        <label className="ui-dialog-field">
          <span>Nome na tela</span>
          <input className="input-login" required autoFocus maxLength={80} placeholder="Morgath" value={pack.name} onChange={(e) => set({ name: e.target.value })} />
        </label>
        <label className="ui-dialog-field">
          <span>Frase abaixo do nome (opcional)</span>
          <input className="input-login" maxLength={120} placeholder="O Devorador de Sóis" value={pack.subtitle} onChange={(e) => set({ subtitle: e.target.value })} />
        </label>
        <ImageField username={username} value={pack.imageId} onChange={(imageId) => set({ imageId })} label="Escolher imagem" />
        <label className="ui-dialog-field">
          <span>Música</span>
          <select className="input-login" value={pack.soundId} onChange={(e) => set({ soundId: e.target.value })}>
            <option value="">Nenhuma</option>
            {sounds.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        {sounds.length === 0 && <small className="muted">Para ter músicas aqui, adicione em Imagens e sons, no menu.</small>}
        {pack.soundId && (
          <label className="ui-dialog-field">
            <span>Depois da apresentação</span>
            <select className="input-login" value={pack.soundMode} onChange={(e) => set({ soundMode: e.target.value })}>
              <option value="track">Ela vira a trilha da luta</option>
              <option value="once">Toca uma vez, por cima da trilha</option>
            </select>
          </label>
        )}
        <div className="scene-row">
          <label className="ui-dialog-field">
            <span>Cor</span>
            <input type="color" className="input-color" value={pack.color} onChange={(e) => set({ color: e.target.value })} />
          </label>
          <label className="ui-dialog-field">
            <span>Segundos na tela</span>
            <input type="number" min={4} max={30} className="input-login" value={pack.seconds} onChange={(e) => set({ seconds: e.target.value })} />
          </label>
        </div>
        {creatures.length > 0 && (
          <label className="ui-dialog-field">
            <span>Criatura do bestiário (opcional)</span>
            <select className="input-login" value={pack.sheetId} onChange={(e) => set({ sheetId: e.target.value })}>
              <option value="">Nenhuma</option>
              {creatures.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name || "Sem nome"}
                </option>
              ))}
            </select>
            <small className="muted">“Apresentar” no token dela já usa este pacote.</small>
          </label>
        )}
        <div className="ui-dialog-actions">
          <button type="submit" className="btn-primary" disabled={busy}>
            Salvar
          </button>
          <button type="button" className="btn-outline" onClick={onClose}>
            Cancelar
          </button>
        </div>
      </form>
    </dialog>
  );
}

/** Pacotes de apresentação do mestre. Com `session`, dá para mostrar para a mesa. */
export default function PresentationPacks({ username, session, creatures = [] }) {
  const [packs, setPacks] = useState([]);
  const [draft, setDraft] = useState(null);
  useEffect(() => subscribePresentations(username, setPacks), [username]);

  const remove = async (pack) => {
    if (await confirmDialog(`Apagar a apresentação "${pack.name}"?`, { confirmLabel: "Apagar", danger: true })) {
      deletePresentation(username, pack.id).catch((err) => notifyError("Não foi possível apagar: " + err.message));
    }
  };

  return (
    <>
      {packs.length === 0 && <p className="muted small">Junte nome, imagem e música para a entrada de um chefe.</p>}
      <ul className="session-media-list">
        {packs.map((p) => (
          <li key={p.id}>
            <span>{p.name}</span>
            {session && (
              <button
                type="button"
                className="btn-primary small"
                onClick={() => playPresentation(session, p).catch((err) => notifyError("Não foi possível mostrar: " + err.message))}
              >
                Apresentar
              </button>
            )}
            <button type="button" className="btn-outline small" onClick={() => setDraft(p)}>
              Editar
            </button>
            <button type="button" className="icon-btn" aria-label={`Apagar ${p.name}`} onClick={() => remove(p)}>
              ×
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className="btn-outline small fullwidth" onClick={() => setDraft({})}>
        + Nova apresentação
      </button>
      {draft && <PackEditor username={username} draft={draft} creatures={creatures} onClose={() => setDraft(null)} />}
    </>
  );
}
