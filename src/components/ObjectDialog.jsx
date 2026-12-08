import React, { useEffect, useRef, useState } from "react";
import { LibraryImage } from "./LibraryImage";
import { deleteObject, takeFromObject, updateObject } from "../services/objectService";
import { logSessionEvent } from "../services/sessionRollService";
import { canTakeFrom, describeEntry } from "../utils/loot";
import { confirmDialog, notifyError } from "../ui/feedback";
import "./ObjectDialog.css";

function ItemRow({ item, takeable, busy, onTake }) {
  const [amount, setAmount] = useState("");
  const wanted = Math.max(1, Math.min(item.quantity, Math.floor(Number(amount)) || item.quantity));
  return (
    <li>
      <span>
        <b>{describeEntry(item)}</b>
        {item.description && <small>{item.description}</small>}
      </span>
      {takeable && item.quantity > 1 && (
        <input
          type="number"
          min={1}
          max={item.quantity}
          className="input-number"
          aria-label={`Quantos de ${item.name}`}
          placeholder={String(item.quantity)}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
      )}
      {takeable && (
        <button type="button" className="btn-primary" disabled={busy} onClick={() => onTake(item, wanted).then(() => setAmount(""))}>
          Pegar
        </button>
      )}
    </li>
  );
}

/** Objeto ou baú aberto por quem clicou nele. `taker` é a ficha que recebe: { username, characterId, name }. */
export default function ObjectDialog({ sessionId, session, object, isGM, players, taker, onClose, onEdit, onMove, onAskTest }) {
  const ref = useRef(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => ref.current?.showModal(), []);

  const chest = object.kind === "chest";
  const takeable = !isGM && canTakeFrom(object) && !!taker.characterId;
  const items = isGM || !chest || object.opened ? object.items || [] : [];

  const patch = (data) => updateObject(sessionId, object.id, data).catch((err) => notifyError("Não foi possível mudar: " + err.message));

  const take = async (item, quantity) => {
    setBusy(true);
    try {
      const taken = await takeFromObject(sessionId, object.id, item.id, quantity, taker.username, taker.characterId);
      logSessionEvent(sessionId, "loot", `${taker.name} pegou ${describeEntry(taken)}${chest ? ` em ${object.name}` : ""}.`, {
        roller: taker.username,
        // Quem não viu o objeto escondido não fica sabendo dele pela conversa.
        ...(object.hidden ? { visibility: "targets", targets: object.visibleTo || [] } : {}),
      });
    } catch (err) {
      notifyError("Não deu para pegar: " + err.message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    onClose(); // a confirmação ficaria atrás deste diálogo
    const ok = await confirmDialog(`Tirar "${object.name}" do mapa?`, {
      message: "O que ainda estiver nele some junto.",
      confirmLabel: "Tirar do mapa",
      danger: true,
    });
    if (ok) deleteObject(sessionId, object.id).catch((err) => notifyError("Não foi possível tirar: " + err.message));
  };

  const toggleViewer = (name) => {
    const list = object.visibleTo || [];
    patch({ visibleTo: list.includes(name) ? list.filter((n) => n !== name) : [...list, name] });
  };

  return (
    <dialog
      ref={ref}
      className="ui-dialog"
      aria-labelledby="object-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === ref.current && onClose()}
    >
      <div className="ui-dialog-body">
        <h3 id="object-title">
          {object.icon} {object.name}
        </h3>
        {object.imageId && <LibraryImage owner={session.gmUsername} id={object.imageId} alt={object.name} />}
        {object.description && <p className="ui-dialog-message">{object.description}</p>}
        {chest && !object.opened && !isGM && <p className="muted">Está fechado.</p>}
        {chest && (isGM || object.opened) && items.length === 0 && <p className="muted">Está vazio.</p>}
        {items.length > 0 && (chest || takeable) && (
          <ul className="object-loot">
            {items.map((i) => (
              // Num objeto avulso, a descrição já está logo acima.
              <ItemRow key={i.id} item={chest ? i : { ...i, description: "" }} takeable={takeable} busy={busy} onTake={take} />
            ))}
          </ul>
        )}
        {!isGM && canTakeFrom(object) && !taker.characterId && <p className="muted">Entre no mapa com uma ficha para pegar.</p>}

        {isGM && (
          <>
            {chest && (
              <button
                type="button"
                className={object.opened ? "btn-outline" : "btn-primary"}
                onClick={() => patch(object.opened ? { opened: false } : { opened: true, openedAt: Date.now() })}
              >
                {object.opened ? "Fechar o baú" : "Abrir para os jogadores"}
              </button>
            )}
            <label className="check-line">
              <input type="checkbox" checked={!!object.hidden} onChange={() => patch({ hidden: !object.hidden })} />
              Escondido
            </label>
            {object.hidden && (
              <>
                <fieldset className="check-list">
                  <legend>Quem já percebeu</legend>
                  {players.length === 0 && <p className="muted">Nenhum jogador na sessão ainda.</p>}
                  {players.map((p) => (
                    <label key={p.username}>
                      <input type="checkbox" checked={(object.visibleTo || []).includes(p.username)} onChange={() => toggleViewer(p.username)} />
                      {p.name}
                    </label>
                  ))}
                </fieldset>
                {players.length > 0 && (
                  <button type="button" className="btn-primary" onClick={onAskTest}>
                    Pedir teste para perceber
                  </button>
                )}
              </>
            )}
            <div className="object-actions">
              <button type="button" className="btn-outline" onClick={onEdit}>
                Editar
              </button>
              <button type="button" className="btn-outline" onClick={onMove}>
                Mover
              </button>
              <button type="button" className="btn-danger" onClick={remove}>
                Tirar
              </button>
            </div>
          </>
        )}
        <div className="ui-dialog-actions">
          <button type="button" className="btn-outline" onClick={onClose}>
            Fechar
          </button>
        </div>
      </div>
    </dialog>
  );
}
