import React, { useLayoutEffect, useRef, useState } from "react";
import UndoButton from "./UndoButton";
import { addTokenEffect, askEffect, changeTokenHp, isNpcToken, removeTokenEffect, tokenUndoKey } from "../services/combatActions";
import { updateToken } from "../services/sessionService";
import { CONDITIONS } from "../utils/conditions";
import { notifyError } from "../ui/feedback";

const MARGIN = 8;

/** Opções de um token: vida, efeitos, condições e aparência. */
export default function TokenMenu({ sessionId, token, at, isGM, health, effects, onClose, onDuplicate, onRemove, onAskTest, onWhisper, onPresent, onOpenSheet }) {
  const ref = useRef(null);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [color, setColor] = useState(token.color || "#6b7280");
  const [place, setPlace] = useState({ left: at.x, top: at.y });
  const npc = isNpcToken(token);
  const conditions = token.conditions || [];

  // Mantém o menu inteiro dentro da tela, seja qual for a altura dele.
  useLayoutEffect(() => {
    const { width, height } = ref.current.getBoundingClientRect();
    setPlace({
      left: Math.max(MARGIN, Math.min(at.x, window.innerWidth - width - MARGIN)),
      top: Math.max(MARGIN, Math.min(at.y, window.innerHeight - height - MARGIN)),
    });
  }, [at.x, at.y, effects.length]);

  const run = async (action) => {
    setBusy(true);
    try {
      await action();
    } catch (err) {
      notifyError("Não foi possível aplicar: " + err.message);
    } finally {
      setBusy(false);
    }
  };

  const changeHp = (sign) => {
    const amount = Math.abs(Number(value) || 0);
    if (!amount) return notifyError("Digite o valor do dano ou da cura.");
    return run(async () => {
      await changeTokenHp(sessionId, token, sign * amount);
      setValue("");
    });
  };

  const setMaxHp = () => {
    const amount = Math.abs(Number(value) || 0);
    if (!amount) return notifyError("Digite quanta vida este token tem.");
    return run(async () => {
      await updateToken(sessionId, token.id, { hp: amount, maxHp: amount });
      setValue("");
    });
  };

  const addEffect = async () => {
    const effect = await askEffect();
    if (effect) await run(() => addTokenEffect(sessionId, token, effect));
  };

  const toggleCondition = (id) =>
    run(() =>
      updateToken(sessionId, token.id, {
        conditions: conditions.includes(id) ? conditions.filter((c) => c !== id) : [...conditions, id],
      })
    );

  return (
    <div className="map-token-menu" ref={ref} style={place} role="dialog" aria-label={`Opções de ${token.characterName}`}>
      <div className="map-token-menu-head">
        <strong>{token.characterName}</strong>
        {isGM && <UndoButton target={tokenUndoKey(token)} />}
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Fechar">
          ×
        </button>
      </div>

      {isGM && (
        <form
          className="map-token-hp"
          onSubmit={(e) => {
            e.preventDefault();
            if (health) changeHp(1);
            else setMaxHp();
          }}
        >
          <label>
            {health ? `Vida ${health.value}/${health.max}` : "Sem vida definida"}
            <input
              type="number"
              inputMode="numeric"
              min={0}
              className="input-number"
              placeholder="Valor"
              value={value}
              onChange={(e) => setValue(e.target.value)}
            />
          </label>
          {health ? (
            <div>
              <button type="submit" className="btn-danger" disabled={busy}>
                Dano
              </button>
              <button type="button" className="btn-success" disabled={busy} onClick={() => changeHp(-1)}>
                Cura
              </button>
              <button type="button" className="btn-outline" disabled={busy} onClick={addEffect}>
                Efeito
              </button>
            </div>
          ) : (
            npc && (
              <div>
                <button type="submit" className="btn-primary" disabled={busy}>
                  Definir vida
                </button>
                <button type="button" className="btn-outline" disabled={busy} onClick={addEffect}>
                  Efeito
                </button>
              </div>
            )
          )}
        </form>
      )}

      {effects.length > 0 && (
        <ul className="map-token-effects">
          {effects.map((e) => (
            <li key={e.id}>
              {e.name || "Efeito"}
              <small>
                {e.damage ? ` ${e.damage} de dano` : ""}
                {e.rounds ? ` · ${e.rounds} rod.` : ""}
              </small>
              {isGM && (
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={`Remover efeito ${e.name}`}
                  disabled={busy}
                  onClick={() => run(() => removeTokenEffect(sessionId, token, e.id))}
                >
                  ×
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      <div className="map-token-conditions" role="group" aria-label="Condições">
        {CONDITIONS.map((c) => (
          <button
            key={c.id}
            type="button"
            title={c.label}
            aria-label={c.label}
            aria-pressed={conditions.includes(c.id)}
            disabled={busy}
            onClick={() => toggleCondition(c.id)}
          >
            {c.icon}
          </button>
        ))}
      </div>

      {onAskTest && (
        <button type="button" className="btn-outline" onClick={onAskTest}>
          Pedir teste
        </button>
      )}
      {onWhisper && (
        <button type="button" className="btn-outline" onClick={onWhisper}>
          Sussurrar
        </button>
      )}
      {onPresent && (
        <button type="button" className="btn-outline" onClick={onPresent}>
          Apresentar para a mesa
        </button>
      )}
      {onOpenSheet && (
        <button type="button" className="btn-outline" onClick={onOpenSheet}>
          Abrir ficha
        </button>
      )}
      <div className="map-token-menu-row">
        <input
          type="color"
          className="input-color"
          aria-label="Cor do token"
          title="Cor do token"
          value={color}
          onChange={(e) => setColor(e.target.value)}
          onBlur={() => color !== token.color && run(() => updateToken(sessionId, token.id, { color }))}
        />
        {isGM && npc && (
          <button type="button" className="btn-outline" onClick={onDuplicate}>
            Duplicar
          </button>
        )}
        <button type="button" className="btn-danger" onClick={onRemove}>
          Remover
        </button>
      </div>
    </div>
  );
}
