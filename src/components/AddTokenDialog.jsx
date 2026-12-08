import React, { useEffect, useRef, useState } from "react";
import { addToken } from "../services/sessionService";
import { RESOURCES, resourceMax } from "../utils/rampageRules";
import { notifyError, toast } from "../ui/feedback";

const HP = RESOURCES.find((r) => r.key === "hp");
const MAX_COPIES = 20;
/** Imagem embutida maior que isto pesaria em todo token; fica só a inicial. */
const MAX_IMAGE = 120000;

const tokenImage = (image) => {
  const text = String(image || "");
  return text.startsWith("http") || (text.startsWith("data:image/") && text.length < MAX_IMAGE) ? text : "";
};

/** O mestre coloca tokens: uma ficha do bestiário, com cópias, ou um token simples. */
export default function AddTokenDialog({ sessionId, username, session, scene, creatures, tokens, onClose }) {
  const ref = useRef(null);
  const sceneCreatures = creatures.filter((c) => scene?.creatureIds?.includes(c.id));
  const [all, setAll] = useState(sceneCreatures.length === 0);
  const [filter, setFilter] = useState("");
  const [creatureId, setCreatureId] = useState("");
  const [name, setName] = useState("");
  const [hp, setHp] = useState("");
  const [count, setCount] = useState("1");
  const [color, setColor] = useState("#b4483a");
  const [size, setSize] = useState("1");
  const [busy, setBusy] = useState(false);

  useEffect(() => ref.current?.showModal(), []);

  const listed = (all ? creatures : sceneCreatures).filter((c) => String(c.name || "").toLowerCase().includes(filter.toLowerCase()));

  const pick = (c) => {
    setCreatureId(c.id);
    setName(c.name || "");
    setHp(HP ? String(resourceMax(HP, c) || "") : "");
  };

  const place = async (e) => {
    e.preventDefault();
    setBusy(true);
    const creature = creatures.find((c) => c.id === creatureId);
    const base = name.trim() || "Token";
    const amount = Math.max(1, Math.min(MAX_COPIES, Math.floor(Number(count)) || 1));
    const taken = tokens.filter((t) => String(t.characterName || "").replace(/ \d+$/, "") === base).length;
    try {
      // Um de cada vez: cada token procura a casa livre depois do anterior.
      for (let i = 0; i < amount; i++) {
        await addToken(sessionId, {
          ownerUsername: username,
          characterId: `npc-${Date.now()}-${i}`,
          sheetId: creature?.id,
          characterName: amount + taken > 1 ? `${base} ${taken + i + 1}` : base,
          x: Math.floor((session.mapWidth || 20) / 2),
          y: Math.floor((session.mapHeight || 15) / 2),
          width: size,
          height: size,
          color,
          image: tokenImage(creature?.image),
          maxHp: Math.max(0, Number(hp) || 0),
          mapIndex: Number(session.currentMapIndex) || 0,
        });
      }
      toast(amount > 1 ? `${amount} tokens no mapa.` : `${base} está no mapa.`, "success");
      onClose();
    } catch (err) {
      notifyError("Não foi possível colocar: " + err.message);
      setBusy(false);
    }
  };

  return (
    <dialog
      ref={ref}
      className="ui-dialog"
      aria-labelledby="add-token-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === ref.current && onClose()}
    >
      <form className="ui-dialog-body" onSubmit={place}>
        <h3 id="add-token-title">Adicionar token</h3>
        {creatures.length > 0 && (
          <fieldset className="pick-list">
            <legend>{all ? "Fichas do bestiário" : "Fichas desta cena"}</legend>
            {all && creatures.length > 8 && (
              <input className="input-login" placeholder="Procurar" aria-label="Procurar ficha" value={filter} onChange={(e) => setFilter(e.target.value)} />
            )}
            <div>
              {listed.map((c) => (
                <label key={c.id} className="pick-chip">
                  <input type="radio" name="creature" checked={creatureId === c.id} onChange={() => pick(c)} />
                  {c.name || "Sem nome"}
                </label>
              ))}
            </div>
            {sceneCreatures.length > 0 && (
              <button type="button" className="link-btn" onClick={() => setAll((v) => !v)}>
                {all ? "Ver só as desta cena" : "Ver todo o bestiário"}
              </button>
            )}
          </fieldset>
        )}
        <label className="ui-dialog-field">
          <span>Nome</span>
          <input
            className="input-login"
            placeholder="Guarda"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <div className="scene-row">
          <label className="ui-dialog-field">
            <span>Vida (só você vê)</span>
            <input type="number" min={0} className="input-login" value={hp} onChange={(e) => setHp(e.target.value)} />
          </label>
          <label className="ui-dialog-field">
            <span>Quantos</span>
            <input type="number" min={1} max={MAX_COPIES} className="input-login" value={count} onChange={(e) => setCount(e.target.value)} />
          </label>
          <label className="ui-dialog-field">
            <span>Tamanho</span>
            <select className="input-login" value={size} onChange={(e) => setSize(e.target.value)}>
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <option key={n} value={n}>
                  {n} × {n}
                </option>
              ))}
            </select>
          </label>
          <label className="ui-dialog-field">
            <span>Cor</span>
            <input type="color" className="input-color" value={color} onChange={(e) => setColor(e.target.value)} />
          </label>
        </div>
        <div className="ui-dialog-actions">
          <button type="submit" className="btn-primary" disabled={busy}>
            {busy ? "Colocando…" : "Colocar no mapa"}
          </button>
          <button type="button" className="btn-outline" onClick={onClose}>
            Cancelar
          </button>
        </div>
      </form>
    </dialog>
  );
}
