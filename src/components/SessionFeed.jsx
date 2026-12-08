import React, { useEffect, useRef, useState } from "react";
import { ImageField, LibraryImage } from "./LibraryImage";
import { ReactionBar } from "./Reactions";
import { saveSessionRoll } from "../services/sessionRollService";
import { dieTone } from "../dice/rollFx";
import { rollDice, tableDice } from "../dice/rollDice";
import { statResolver } from "../utils/rampageRules";

const time = (ms) => new Date(ms).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

function RollEntry({ entry }) {
  const natural = dieTone({ sides: 20, value: entry.natural });
  return (
    <div className={`feed-roll ${natural ? `feed-roll--${natural}` : ""}`}>
      <span>
        {entry.diceString}
        <small>
          {(entry.results || []).map((v, i) => (
            <span
              key={i}
              className={`${entry.dropped?.[i] ? "is-dropped" : ""} ${entry.diceSet ? "feed-die" : ""}`}
              style={entry.diceSet ? { background: entry.diceSet.color, color: entry.diceSet.ink } : undefined}
            >
              {v}
            </span>
          ))}
          {entry.modifier ? <span>{entry.modifier > 0 ? `+${entry.modifier}` : entry.modifier}</span> : null}
        </small>
      </span>
      <strong>
        {entry.total}
        {entry.success !== undefined && (
          <small className={`feed-verdict ${entry.success ? "is-pass" : "is-fail"}`}> {entry.success ? "sucesso" : "falha"}</small>
        )}
      </strong>
    </div>
  );
}

function RequestEntry({ entry, feed, isGM }) {
  return (
    <div className="feed-request">
      <strong>{entry.title}</strong>
      {isGM && entry.dc > 0 && <small className="muted"> · dificuldade {entry.dc}</small>}
      <ul>
        {(entry.targets || []).map((name) => {
          const answer = feed.find((r) => r.requestId === entry.id && r.roller === name);
          const passed = answer?.success ?? (isGM && entry.dc > 0 && answer ? answer.total >= entry.dc : undefined);
          const verdict = passed === undefined ? "" : passed ? "is-pass" : "is-fail";
          return (
            <li key={name}>
              <span>{answer?.characterName || name}</span>
              <b className={verdict}>
                {answer ? answer.total : "…"}
                {verdict === "is-pass" ? " passou" : verdict === "is-fail" ? " falhou" : ""}
              </b>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/**
 * Conversa e rolagens da sessão. "/r 2d6+3" rola direto pelo chat.
 * `people` é com quem dá para sussurrar: [{ username, name }]; `to` é quem recebe, ou "" para a mesa toda.
 */
export default function SessionFeed({ sessionId, feed, username, sheet, stats, isGM, visible, people, to, onTo }) {
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [imageId, setImageId] = useState("");
  const recipient = people.find((p) => p.username === to);
  const nameOf = (name) => people.find((p) => p.username === name)?.name || name;
  const myName = isGM ? "Mestre" : sheet?.id ? sheet.name : username;
  const listRef = useRef(null);
  const atEndRef = useRef(true);
  const rollingRef = useRef(false);

  useEffect(() => {
    const el = listRef.current;
    if (el && visible && atEndRef.current) el.scrollTop = el.scrollHeight;
  }, [feed, visible]);

  const send = async (e) => {
    e.preventDefault();
    const message = text.trim().slice(0, 1000);
    const image = recipient ? imageId : "";
    if (!message && !image) return;
    const author = {
      roller: username,
      characterId: sheet?.id || null,
      characterName: myName,
      ...(recipient ? { visibility: "targets", targets: [recipient.username] } : { visibility: "all" }),
    };
    const command = message.match(/^\/(?:r|rolar)\s+(.+)$/i);
    if (command) {
      if (rollingRef.current) return;
      rollingRef.current = true;
      const roll = await rollDice(command[1], statResolver(stats));
      rollingRef.current = false;
      if (roll.error) {
        setError(roll.error);
        return;
      }
      saveSessionRoll(sessionId, {
        ...author,
        kind: "roll",
        ...tableDice(roll),
        diceString: roll.formula,
        results: roll.dice.map((d) => d.value),
        dropped: roll.dice.map((d) => d.dropped),
        natural: roll.natural,
        modifier: roll.modifier,
        total: roll.total,
        attribute: "puro",
      });
    } else {
      saveSessionRoll(sessionId, { ...author, kind: "chat", text: message, ...(image ? { imageId: image } : {}) });
      setImageId("");
    }
    atEndRef.current = true;
    setText("");
    setError("");
  };

  return (
    <div className="feed">
      <ol
        className="feed-list"
        ref={listRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          atEndRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
        }}
      >
        {feed.length === 0 && <li className="muted">As mensagens e rolagens da mesa aparecem aqui.</li>}
        {feed.map((entry) => entry.kind === "event" ? (
          <li key={entry.id} className="feed-item feed-event">{entry.text}</li>
        ) : (
          <li key={entry.id} className={`feed-item ${entry.roller === username ? "feed-item--mine" : ""}`}>
            <div className="feed-meta">
              <b>{entry.characterName || entry.roller}</b>
              {entry.visibility === "gm" && <em>secreta</em>}
              {entry.visibility === "targets" && entry.kind !== "request" && (
                <em>{entry.roller === username || !entry.targets?.includes(username) ? `só para ${entry.targets?.map(nameOf).join(", ")}` : "só para você"}</em>
              )}
              <time>{time(entry.timestamp)}</time>
            </div>
            {entry.kind === "chat" && entry.text && <p>{entry.text}</p>}
            {entry.imageId && <LibraryImage owner={entry.roller} id={entry.imageId} alt={`Imagem de ${entry.characterName || entry.roller}`} />}
            {entry.kind === "request" && <RequestEntry entry={entry} feed={feed} isGM={isGM} />}
            {entry.kind !== "chat" && entry.kind !== "request" && <RollEntry entry={entry} />}
          </li>
        ))}
      </ol>
      <ReactionBar sessionId={sessionId} username={username} name={myName} />
      <div className="feed-to">
        <select className="select" aria-label="Quem recebe a mensagem" value={recipient ? to : ""} onChange={(e) => onTo(e.target.value)}>
          <option value="">Para toda a mesa</option>
          {people.map((p) => (
            <option key={p.username} value={p.username}>
              Sussurrar para {p.name}
            </option>
          ))}
        </select>
        {recipient && <ImageField username={username} value={imageId} onChange={setImageId} />}
      </div>
      {recipient && !isGM && recipient.name !== "Mestre" && <small className="muted feed-to-note">O mestre também vê os sussurros.</small>}
      <form className={`feed-form ${recipient ? "feed-form--whisper" : ""}`} onSubmit={send}>
        <input
          className="input-new"
          value={text}
          maxLength={1000}
          aria-label="Mensagem para a mesa"
          placeholder={recipient ? `Só para ${recipient.name}` : "Mensagem, ou /r 2d6+3"}
          onChange={(e) => {
            setText(e.target.value);
            setError("");
          }}
        />
        <button type="submit" className="btn-primary">
          Enviar
        </button>
      </form>
      {error && <p className="error-message">{error}</p>}
    </div>
  );
}
