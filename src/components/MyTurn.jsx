/**
 * "Minha vez": no celular, na vez do jogador, mostra só o essencial da ficha.
 * É uma peça à parte. Para tirar do app, apague este arquivo, MyTurn.css e o uso em EditorLayout.jsx.
 */
import React, { useEffect, useState } from "react";
import VitalsStrip from "./VitalsStrip";
import { abilityDice, checkAbility, runAbility } from "../utils/abilityUse";
import { getCurrentParticipant, normalizeRoundTracker } from "../utils/roundTracker";
import { resourceName } from "../utils/rampageRules";
import { notifyError } from "../ui/feedback";
import "./MyTurn.css";

/** `roll(fórmula, título)` e `rollShortcut(atalho)` são os da tela principal. */
export default function MyTurn({ session, username, store, stats, roll, rollShortcut }) {
  const tracker = normalizeRoundTracker(session.roundTracker);
  const current = getCurrentParticipant(tracker);
  const mine = session.gmUsername !== username && current?.ownerUsername === username;
  const turn = mine ? `${tracker.initiativeAt || 0}:${tracker.currentRound}:${tracker.currentTurnIndex}` : "";
  const [open, setOpen] = useState(false);
  const { sheet, characters, selectCharacter, commitSheet } = store;

  useEffect(() => setOpen(!!turn), [turn]);
  // Ir para outra parte do app pela barra de baixo fecha o painel, que fica por cima de tudo.
  useEffect(() => {
    if (!open) return;
    const onClick = (e) => e.target.closest?.(".bottom-nav") && setOpen(false);
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [open]);

  // Abre a ficha de quem está na vez, se a pessoa joga com mais de uma.
  const wanted = current?.characterId;
  const needsSwitch = open && mine && wanted && wanted !== sheet.id && characters.some((c) => c.id === wanted);
  useEffect(() => {
    if (needsSwitch) selectCharacter(wanted);
  }, [needsSwitch, wanted, selectCharacter]);

  if (!mine || !sheet.id) return null;
  if (!open) {
    return (
      <button type="button" className="btn-primary my-turn-pill" onClick={() => setOpen(true)}>
        Minha vez
      </button>
    );
  }

  const usable = (sheet.abilities || []).map((ability) => ({ ability, ...checkAbility(sheet, ability) })).filter((a) => !a.problem);
  const hidden = (sheet.abilities || []).length - usable.length;
  const shortcuts = sheet.diceShortcuts || [];
  const use = (ability) => {
    const problem = runAbility({ sheet, ability, stats, roll, commit: commitSheet });
    if (problem) notifyError(problem);
  };

  return (
    <section className="my-turn" aria-label="Minha vez">
      <header>
        <div>
          <small>Rodada {tracker.currentRound}</small>
          <h2>Vez de {sheet.name}</h2>
        </div>
        <button type="button" className="btn-outline" onClick={() => setOpen(false)}>
          Ver tudo
        </button>
      </header>
      <VitalsStrip sheet={sheet} />
      {sheet.effects?.length > 0 && <p className="muted">Efeitos: {sheet.effects.map((e) => e.name).join(", ")}</p>}
      {shortcuts.length > 0 && (
        <>
          <h3>Atalhos</h3>
          <div className="my-turn-grid">
            {shortcuts.map((s) => (
              <button key={s.id} type="button" onClick={() => rollShortcut(s)}>
                <strong>{s.label}</strong>
                <small>{s.diceString}</small>
              </button>
            ))}
          </div>
        </>
      )}
      <h3>Habilidades que dá para usar</h3>
      {usable.length === 0 && <p className="muted">Nenhuma agora.</p>}
      <div className="my-turn-grid">
        {usable.map(({ ability, cost, resource }) => (
          <button key={ability.id} type="button" onClick={() => use(ability)}>
            <strong>{ability.title || "Sem nome"}</strong>
            <small>{[cost > 0 && `${cost} de ${resourceName(resource)}`, abilityDice(ability, stats)].filter(Boolean).join(" · ") || "Sem custo"}</small>
          </button>
        ))}
      </div>
      {hidden > 0 && usable.length > 0 && <p className="muted">{hidden === 1 ? "1 escondida" : `${hidden} escondidas`} por falta de recurso.</p>}
    </section>
  );
}
