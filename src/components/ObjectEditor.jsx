import React, { useEffect, useRef, useState } from "react";
import { ImageField } from "./LibraryImage";
import { addObject, updateObject } from "../services/objectService";
import { toEntry } from "../utils/loot";
import { system } from "../systems";
import { notifyError } from "../ui/feedback";

const ICONS = {
  item: ["📦", "🗝️", "📜", "📖", "💎", "🧪", "⚔️", "🛡️", "🏺", "💍", "🍖", "🔦"],
  chest: ["🧰", "🎁", "🎒", "⚰️", "🗄️", "💰"],
};
const COINS = system.sheet.coins;

/** O mestre monta um objeto pegável ou um baú. `draft` é um objeto salvo, ou { kind, x, y, mapIndex } para um novo. */
export default function ObjectEditor({ sessionId, username, draft, onClose }) {
  const ref = useRef(null);
  const chest = draft.kind === "chest";
  const saved = draft.items || [];
  const [name, setName] = useState(draft.name || "");
  const [icon, setIcon] = useState(draft.icon || ICONS[draft.kind][0]);
  const [imageId, setImageId] = useState(draft.imageId || "");
  const [description, setDescription] = useState(draft.description || "");
  const [quantity, setQuantity] = useState(saved[0]?.quantity || 1);
  const [items, setItems] = useState(() => (chest ? saved.filter((i) => !i.coin) : []));
  const [coins, setCoins] = useState(() => Object.fromEntries(saved.filter((i) => i.coin).map((i) => [i.coin, i.quantity])));
  const [fixed, setFixed] = useState(!!draft.fixed);
  const [hidden, setHidden] = useState(!!draft.hidden);
  const [busy, setBusy] = useState(false);

  useEffect(() => ref.current?.showModal(), []);

  const editItem = (id, patch) => setItems((list) => list.map((i) => (i.id === id ? { ...i, ...patch } : i)));

  const save = async (e) => {
    e.preventDefault();
    const title = name.trim() || (chest ? "Baú" : "Objeto");
    const contents = chest
      ? [
          ...items.filter((i) => i.name.trim()).map(toEntry),
          ...COINS.filter((c) => Number(coins[c.key]) > 0).map((c) =>
            toEntry({ id: `coin-${c.key}`, name: c.label, quantity: coins[c.key], coin: c.key })
          ),
        ]
      : [toEntry({ ...saved[0], name: title, description, quantity })];
    const data = { name: title, icon, imageId, description: description.trim(), items: contents, fixed: !chest && fixed, hidden };
    setBusy(true);
    try {
      if (draft.id) await updateObject(sessionId, draft.id, data);
      else await addObject(sessionId, { ...data, kind: draft.kind, x: draft.x, y: draft.y, mapIndex: draft.mapIndex });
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
      aria-labelledby="object-editor-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <form className="ui-dialog-body" onSubmit={save}>
        <h3 id="object-editor-title">{chest ? "Baú de recompensas" : "Objeto no mapa"}</h3>
        <label className="ui-dialog-field">
          <span>Nome</span>
          <input
            className="input-login"
            autoFocus
            maxLength={80}
            placeholder={chest ? "Baú do capitão" : "Chave enferrujada"}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <div className="object-icons" role="group" aria-label="Símbolo no mapa">
          {ICONS[draft.kind].map((i) => (
            <button key={i} type="button" aria-pressed={icon === i} aria-label={`Símbolo ${i}`} onClick={() => setIcon(i)}>
              {i}
            </button>
          ))}
        </div>
        <label className="ui-dialog-field">
          <span>Descrição</span>
          <textarea className="input-login" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
        </label>
        <ImageField username={username} value={imageId} onChange={setImageId} label="Adicionar imagem" />
        {!chest && (
          <>
            <label className="check-line">
              <input type="checkbox" checked={!fixed} onChange={(e) => setFixed(!e.target.checked)} />
              Os jogadores podem pegar e guardar
            </label>
            {!fixed && (
              <label className="ui-dialog-field">
                <span>Quantidade</span>
                <input type="number" min={1} className="input-login" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
              </label>
            )}
          </>
        )}
        {chest && (
          <fieldset className="object-items">
            <legend>O que tem dentro</legend>
            {items.map((i) => (
              <div key={i.id} className="object-item">
                <input
                  className="input-login"
                  aria-label="Nome do item"
                  placeholder="Item"
                  value={i.name}
                  onChange={(e) => editItem(i.id, { name: e.target.value })}
                />
                <input
                  type="number"
                  min={1}
                  className="input-login"
                  aria-label="Quantidade"
                  value={i.quantity}
                  onChange={(e) => editItem(i.id, { quantity: e.target.value })}
                />
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={`Tirar ${i.name || "item"}`}
                  onClick={() => setItems((list) => list.filter((x) => x.id !== i.id))}
                >
                  ×
                </button>
                <input
                  className="input-login"
                  aria-label="Descrição do item"
                  placeholder="Descrição (opcional)"
                  value={i.description}
                  onChange={(e) => editItem(i.id, { description: e.target.value })}
                />
              </div>
            ))}
            <button type="button" className="btn-outline" onClick={() => setItems((list) => [...list, { ...toEntry(), name: "" }])}>
              + Item
            </button>
            {COINS.length > 0 && (
              <div className="object-coins">
                {COINS.map((c) => (
                  <label key={c.key} className="ui-dialog-field">
                    <span>{c.label}</span>
                    <input
                      type="number"
                      min={0}
                      className="input-login"
                      value={coins[c.key] || ""}
                      placeholder="0"
                      onChange={(e) => setCoins((v) => ({ ...v, [c.key]: e.target.value }))}
                    />
                  </label>
                ))}
              </div>
            )}
          </fieldset>
        )}
        <label className="check-line">
          <input type="checkbox" checked={hidden} onChange={(e) => setHidden(e.target.checked)} />
          Escondido: só vê quem passar num teste que você pedir
        </label>
        <div className="ui-dialog-actions">
          <button type="submit" className="btn-primary" disabled={busy}>
            {draft.id ? "Salvar" : "Colocar no mapa"}
          </button>
          <button type="button" className="btn-outline" onClick={onClose}>
            Cancelar
          </button>
        </div>
      </form>
    </dialog>
  );
}
