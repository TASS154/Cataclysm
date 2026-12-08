import React, { useEffect, useRef, useState } from "react";
import { saveSessionRoll } from "../services/sessionRollService";
import { ALL_STATS, SKILLS, STAT_LABELS, TEST, skillCheck } from "../utils/rampageRules";
import { notifyError, toast } from "../ui/feedback";

/**
 * O mestre escolhe quem precisa rolar e o quê. `players`: [{ username, name, characterId }].
 * `reveal` é o objeto escondido que passa a ser visto por quem tiver sucesso.
 */
export default function AskTestDialog({ sessionId, username, players, preselected = [], reveal, onClose }) {
  const ref = useRef(null);
  const [targets, setTargets] = useState(() => (preselected.length ? preselected : players.map((p) => p.username)));
  const [title, setTitle] = useState("");
  const [attribute, setAttribute] = useState(ALL_STATS[0] || "puro");
  const [mode, setMode] = useState("normal");
  const [dc, setDc] = useState("");
  const [secret, setSecret] = useState(!!reveal);

  useEffect(() => ref.current?.showModal(), []);

  const toggle = (name) => setTargets((list) => (list.includes(name) ? list.filter((n) => n !== name) : [...list, name]));

  const skill = attribute.startsWith("pericia:") ? attribute.slice(8) : "";
  const name = skill ? skillCheck(skill).title : STAT_LABELS[attribute] || attribute;

  const send = async (e) => {
    e.preventDefault();
    if (!targets.length) return notifyError("Escolha pelo menos uma pessoa.");
    await saveSessionRoll(sessionId, {
      kind: "request",
      roller: username,
      characterName: "Mestre",
      title: title.trim() || (attribute === "puro" ? "Teste" : `Teste de ${name}`),
      attribute: skill ? skillCheck(skill).attributeKey : attribute,
      ...(skill ? { skill, skillLabel: name } : {}),
      mode,
      dc: Number(dc) || 0,
      secret,
      targets,
      ...(reveal ? { revealId: reveal.id } : {}),
      characters: Object.fromEntries(players.filter((p) => targets.includes(p.username)).map((p) => [p.username, p.characterId || ""])),
      visibility: secret ? "targets" : "all",
    });
    toast("Teste pedido.", "success");
    onClose();
  };

  return (
    <dialog
      ref={ref}
      className="ui-dialog"
      aria-labelledby="ask-test-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === ref.current && onClose()}
    >
      <form className="ui-dialog-body" onSubmit={send}>
        <h3 id="ask-test-title">{reveal ? "Teste para perceber" : "Pedir teste"}</h3>
        {reveal && <p className="ui-dialog-message">Quem passar vê “{reveal.name}” no mapa. O pedido não mostra o nome dele.</p>}
        <fieldset className="check-list">
          <legend>Quem rola</legend>
          {players.length === 0 && <p className="muted">Nenhum jogador na sessão ainda.</p>}
          {players.map((p) => (
            <label key={p.username}>
              <input type="checkbox" checked={targets.includes(p.username)} onChange={() => toggle(p.username)} />
              {p.name}
              {p.name !== p.username && <small>{p.username}</small>}
            </label>
          ))}
        </fieldset>
        <label className="ui-dialog-field">
          <span>{SKILLS.length ? "Atributo ou perícia" : "Atributo"}</span>
          <select className="input-login" value={attribute} onChange={(e) => setAttribute(e.target.value)}>
            {ALL_STATS.map((k) => (
              <option key={k} value={k}>
                {STAT_LABELS[k] || k}
              </option>
            ))}
            {SKILLS.length > 0 && (
              <optgroup label="Perícias">
                {SKILLS.map((s) => (
                  <option key={s.key} value={`pericia:${s.key}`}>
                    {s.label}
                  </option>
                ))}
              </optgroup>
            )}
            {!(reveal && TEST.under) && <option value="puro">Só o dado ({TEST.dice})</option>}
          </select>
        </label>
        <label className="ui-dialog-field">
          <span>Motivo (opcional)</span>
          <input className="input-login" value={title} maxLength={80} placeholder="Perceber a emboscada" onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label className="ui-dialog-field">
          <span>Modo</span>
          <select className="input-login" value={mode} onChange={(e) => setMode(e.target.value)}>
            <option value="normal">Normal</option>
            <option value="advantage">Vantagem</option>
            <option value="disadvantage">Desvantagem</option>
          </select>
        </label>
        {!TEST.under && (
          <label className="ui-dialog-field">
            <span>{reveal ? "Dificuldade (só você vê)" : "Dificuldade (opcional, só você vê)"}</span>
            <input type="number" min={reveal ? 1 : 0} required={!!reveal} className="input-login" value={dc} onChange={(e) => setDc(e.target.value)} />
          </label>
        )}
        <label className="check-line">
          <input type="checkbox" checked={secret} onChange={(e) => setSecret(e.target.checked)} />
          Só você e quem rolou veem o resultado
        </label>
        <div className="ui-dialog-actions">
          <button type="submit" className="btn-primary" disabled={!players.length}>
            Pedir
          </button>
          <button type="button" className="btn-outline" onClick={onClose}>
            Cancelar
          </button>
        </div>
      </form>
    </dialog>
  );
}
