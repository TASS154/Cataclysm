import React, { useEffect, useImperativeHandle, useRef, useState } from "react";
import { MAX_DICE, dieSides, parseFormula, rollDie } from "../utils/dice";
import { dieTone } from "../dice/rollFx";
import { DICE_MODES, TUMBLE_MS, getDiceMode, getShowOthers, preloadDice, rollDice, setDiceMode, setShowOthers, tableDice } from "../dice/rollDice";
import { getRollHistory, saveRollToHistory } from "../services/rollHistoryService";
import { saveSessionRoll } from "../services/sessionRollService";
import { updateSession } from "../services/sessionService";
import { ALL_STATS, FOCUS, SKILLS, STAT_LABELS, TEST, critEffect, isSpecialTotal, rollModifier, skillCheck, statResolver, testDice } from "../utils/rampageRules";
import { focusActiveText, getEffectiveStats } from "../utils/sheetModel";
import { notifyError, toast } from "../ui/feedback";
import { system } from "../systems";
import "./DiceRoller.css";

const TEST_DIE = `d${TEST.sides}`;
const isTestDice = (type, count) => type === TEST_DIE && Number(count) === TEST.count;
const MODES = [
  { id: "normal", label: "Normal" },
  { id: "advantage", label: "Vantagem" },
  { id: "disadvantage", label: "Desvantagem" },
];
const signed = (n) => (n >= 0 ? `+ ${n}` : `− ${Math.abs(n)}`);

/** Um dado que "gira" por números antes de parar no resultado. */
function Die({ die, delay, animate }) {
  const [shown, setShown] = useState(() => (animate ? rollDie(die.sides) : die.value));
  const [settled, setSettled] = useState(!animate);

  useEffect(() => {
    if (!animate) return;
    const spin = setInterval(() => setShown(rollDie(die.sides)), 55);
    const stop = setTimeout(() => {
      clearInterval(spin);
      setShown(die.value);
      setSettled(true);
    }, TUMBLE_MS + delay);
    return () => {
      clearInterval(spin);
      clearTimeout(stop);
    };
  }, [die, delay, animate]);

  const extreme = settled ? dieTone(die) : "";
  return (
    <span className={`die-aura ${extreme ? `die-aura--${extreme}` : ""}`}>
      <span
        className={`die die--d${die.sides} ${settled ? "die--settled" : "die--rolling"} ${die.dropped && settled ? "die--dropped" : ""} ${
          extreme ? `die--${extreme}` : ""
        }`}
        title={`d${die.sides}${die.dropped ? " (descartado)" : ""}`}
      >
        {shown}
      </span>
    </span>
  );
}

/** `diceSet` é o conjunto personalizado em uso, ou null. */
export default function DiceRoller({ sheet, effectiveStats, onCommitSheet, username, sessionId, diceSet, onOpenSets, ref }) {
  const stats = effectiveStats || sheet?.stats || {};
  const shortcuts = sheet?.diceShortcuts || [];
  const power = sheet?.pendingRollPower || null;
  const resolve = statResolver(stats);

  const [tab, setTab] = useState("roll");
  const [type, setType] = useState(TEST_DIE);
  const [count, setCount] = useState(TEST.count);
  const [attribute, setAttribute] = useState("puro");
  const [manualMod, setManualMod] = useState("");
  const [mode, setMode] = useState("normal");
  const [secret, setSecret] = useState(false);
  const [formula, setFormula] = useState("");
  const [formulaError, setFormulaError] = useState("");
  const [result, setResult] = useState(null);
  const [settled, setSettled] = useState(true);
  const [shortcutName, setShortcutName] = useState("");
  const [shortcutFormula, setShortcutFormula] = useState("");
  const [addingShortcut, setAddingShortcut] = useState(false);
  const [history, setHistory] = useState([]);
  const [historyFilter, setHistoryFilter] = useState("");
  const settleTimer = useRef(null);
  const [diceMode, setDiceModeState] = useState(getDiceMode);
  const [showOthers, setShowOthersState] = useState(getShowOthers);
  const [rolling, setRolling] = useState(false);
  const rollingRef = useRef(false);

  useEffect(preloadDice, []);

  /** Rola e espera os dados pararem. Devolve null se já houver dados na mesa. */
  const throwFormula = async (text, options) => {
    if (rollingRef.current) return null;
    const check = parseFormula(text, resolve);
    if (check.error) return check;
    rollingRef.current = true;
    setRolling(true);
    try {
      return await rollDice(text, resolve, options);
    } finally {
      rollingRef.current = false;
      setRolling(false);
      setDiceModeState(getDiceMode()); // pode ter mudado se o aparelho não suportar 3D
    }
  };

  useEffect(() => {
    if (username && tab === "history") return getRollHistory(username, setHistory, 30);
  }, [username, tab]);

  useEffect(() => () => clearTimeout(settleTimer.current), []);

  const isTest = isTestDice(type, count);
  // "pericia:luta" no seletor é uma perícia; o resto é atributo.
  const picked = attribute.startsWith("pericia:") ? skillCheck(attribute.slice(8), sheet) : { attributeKey: attribute, bonus: 0 };
  const modifier = (picked.attributeKey === "puro" ? 0 : rollModifier(stats[picked.attributeKey])) + picked.bonus + (Number(manualMod) || 0);

  /** Regra especial do sistema (no Cataclysm, o Air Break): avisa só o mestre da sessão, não o jogador. */
  const notifySpecial = (roll, who, isCheck) => {
    if (!sessionId || (roll.natural === null && !isCheck) || !isSpecialTotal(roll.total)) return;
    updateSession(sessionId, {
      lastAirBreak: {
        at: Date.now(),
        roller: username || "?",
        characterName: who?.name || username || "?",
        characterId: who?.id || null,
        ownerUsername: username || null,
        d20: roll.natural ?? roll.total - roll.modifier,
        total: roll.total,
        detail: system.dice.special.detail || "",
      },
    }).catch(console.error);
  };

  /** Mostra, publica na mesa e guarda no histórico. */
  const present = (roll, { label, attributeKey = "puro", kind = "roll", who = sheet, requestId, gmOnly = false, isCheck = false, target = null } = {}) => {
    const verdict = target === null ? {} : { target, success: roll.total <= target };
    setResult({ ...roll, ...verdict, face: roll.natural ?? (isCheck ? roll.total - roll.modifier : null), label, id: Date.now() + Math.random() });
    setSettled(roll.animation !== "light");
    clearTimeout(settleTimer.current);
    const wait = roll.animation !== "light" ? 0 : TUMBLE_MS + Math.min(roll.dice.length, 8) * 45;
    settleTimer.current = setTimeout(() => setSettled(true), wait);

    const payload = {
      kind,
      diceString: label,
      results: roll.dice.map((d) => d.value),
      dropped: roll.dice.map((d) => d.dropped),
      natural: roll.natural,
      modifier: roll.modifier,
      total: roll.total,
      attribute: attributeKey,
      ...verdict,
    };
    if (username) saveRollToHistory(username, payload);
    if (sessionId) {
      saveSessionRoll(sessionId, {
        ...payload,
        ...tableDice(roll),
        roller: username,
        characterId: who?.id || null,
        characterName: who?.id ? who.name : username,
        visibility: secret || gmOnly ? "gm" : "all",
        ...(requestId ? { requestId } : {}),
      });
    }
    notifySpecial(roll, who, isCheck);
  };

  /**
   * Rola dados com um atributo somado. Os dados de teste do sistema aceitam vantagem e gastam o poder ativo.
   * Em sistemas de rolar abaixo, atributo e bônus viram o alvo em vez de somar.
   * `who` é a ficha que rola, quando não é a que está aberta.
   */
  const rollCheck = async ({ dieType = TEST_DIE, amount = TEST.count, rollMode = "normal", attributeKey = "puro", bonus = 0, title, who = sheet, ...extra }) => {
    const single = isTestDice(dieType, amount);
    const own = who?.id === sheet?.id;
    const activePower = own ? power : null;
    if (activePower && !single) {
      notifyError(`Com um poder ativo, role um teste (${TEST.dice}).`);
      return null;
    }
    const certain = activePower === "certainty";
    const picked = certain || !single ? "normal" : activePower === "inspiration" ? "advantage" : rollMode;
    const dice =
      single
        ? testDice(picked)
        : `${Math.max(1, Math.min(MAX_DICE, Math.floor(Number(amount)) || 1))}${dieType}`;
    const name = certain
      ? FOCUS.certainty
      : activePower === "inspiration"
        ? FOCUS.inspiration
        : picked === "normal"
          ? dice
          : MODES.find((m) => m.id === picked).label;
    const base = own ? stats : getEffectiveStats(who);
    const mod = (attributeKey === "puro" ? 0 : rollModifier(base[attributeKey])) + (Number(bonus) || 0);
    const target = TEST.under && single && (attributeKey !== "puro" || mod !== 0) ? mod : null;
    const roll = await throwFormula(
      target !== null ? dice : `${dice}${mod < 0 ? "-" : "+"}${Math.abs(mod)}`,
      certain ? { forced: FOCUS.certaintyValue } : undefined
    );
    if (!roll) return null;
    if (roll.error) {
      notifyError(roll.error);
      return null;
    }
    const attrText = attributeKey === "puro" ? "" : ` ${target === null ? "+" : "≤"} ${STAT_LABELS[attributeKey] || attributeKey}`;
    const label = `${title ? `${title}: ` : ""}${name}${attrText}`;
    present(roll, { label, attributeKey, who, isCheck: single, target, ...extra });
    if (activePower && onCommitSheet) onCommitSheet((s) => ({ ...s, pendingRollPower: null }));
    return { ...roll, label, success: target === null ? undefined : roll.total <= target };
  };

  const rollSelected = () =>
    rollCheck({ dieType: type, amount: count, rollMode: mode, ...picked, bonus: picked.bonus + (Number(manualMod) || 0) });

  const rollText = async (text, label = text) => {
    const roll = await throwFormula(text);
    if (!roll) return "";
    if (roll.error) return roll.error;
    present(roll, { label });
    return "";
  };

  // Para a ficha, os pedidos do mestre e o painel da vez rolarem por aqui.
  useImperativeHandle(ref, () => ({
    rollCheck,
    rollShortcut,
    isRolling: () => rollingRef.current,
    roll: async (text, label) => {
      const roll = await throwFormula(text);
      if (roll && !roll.error) present(roll, { label });
      return roll;
    },
  }));

  const rollShortcut = async (sc) => {
    // Atalhos antigos guardam o atributo à parte da fórmula.
    const attr = sc.modifierAttr && sc.modifierAttr !== "puro" ? `+${sc.modifierAttr}` : "";
    const error = await rollText(`${sc.diceString || TEST.dice}${attr}`, sc.label);
    if (error) notifyError(`${sc.label}: ${error}`);
  };

  const rollInitiative = async () => {
    const roll = await throwFormula(system.dice.initiative);
    if (!roll) return;
    if (roll.error) notifyError(roll.error);
    else present(roll, { label: "Iniciativa", kind: "initiative" });
  };

  const addShortcut = (e) => {
    e.preventDefault();
    const check = parseFormula(shortcutFormula, resolve);
    if (check.error) {
      notifyError(check.error);
      return;
    }
    onCommitSheet((s) => ({
      ...s,
      diceShortcuts: [
        ...(s.diceShortcuts || []),
        { id: Date.now(), label: shortcutName.trim(), diceString: shortcutFormula.trim(), modifierAttr: "puro" },
      ],
    }));
    setShortcutName("");
    setShortcutFormula("");
    setAddingShortcut(false);
  };

  const removeShortcut = (sc) => {
    onCommitSheet((s) => ({ ...s, diceShortcuts: (s.diceShortcuts || []).filter((x) => x.id !== sc.id) }));
    toast(`Atalho "${sc.label}" removido.`, "info", {
      action: {
        label: "Desfazer",
        onClick: () => onCommitSheet((s) => ({ ...s, diceShortcuts: [...(s.diceShortcuts || []), sc] })),
      },
    });
  };

  const tip = settled && result ? critEffect(result.face) : null;
  const tone = settled && ({ max: "max", min: "min" }[dieTone({ sides: 20, value: result?.natural })] || "");
  const shownHistory = history.filter((r) =>
    String(r.diceString || "").toLowerCase().includes(historyFilter.toLowerCase())
  );
  const rollLabel = `Rolar ${isTest && mode !== "normal" ? `${TEST.count + 1}${type}` : `${count || 1}${type}`}${
    !modifier ? "" : TEST.under && isTest ? ` ≤ ${modifier}` : ` ${signed(modifier)}`
  }`;

  return (
    <div className="dice">
      <div className="dice-head">
        <h2>{tab === "roll" ? "Dados" : "Histórico"}</h2>
        <button type="button" className="link-btn" onClick={() => setTab(tab === "roll" ? "history" : "roll")}>
          {tab === "roll" ? "Ver histórico" : "Voltar aos dados"}
        </button>
      </div>

      {tab === "roll" && (
        <>
          <div className={`dice-stage ${tone ? `dice-stage--${tone}` : ""}`} aria-live="polite">
            {rolling ? (
              <span className="dice-stage-empty">Rolando…</span>
            ) : result ? (
              <>
                <span className="dice-stage-label">{result.label}</span>
                <div
                  className="dice-stage-dice"
                  key={result.id}
                  style={diceSet ? { "--die-color": diceSet.color, "--die-ink": diceSet.ink } : undefined}
                >
                  {result.dice.slice(0, 24).map((d, i) => (
                    <Die key={i} die={d} delay={Math.min(i, 8) * 45} animate={result.animation === "light"} />
                  ))}
                  {result.dice.length > 24 && <span className="muted">+{result.dice.length - 24} dados</span>}
                  {result.modifier !== 0 && <span className="dice-mod">{signed(result.modifier)}</span>}
                </div>
                <strong className={`dice-total ${settled ? "is-settled" : ""}`}>{settled ? result.total : "…"}</strong>
                {settled && result.success !== undefined && (
                  <p className={`dice-verdict ${result.success ? "is-pass" : "is-fail"}`}>
                    {result.success ? "Sucesso" : "Falha"} (alvo {result.target})
                  </p>
                )}
                {tip && (
                  <p className="dice-tip">
                    <b>{tip.title}.</b> {tip.detail}
                  </p>
                )}
              </>
            ) : (
              <span className="dice-stage-empty">Escolha o dado e role.</span>
            )}
          </div>

          {power && (
            <p className="dice-power">
              {focusActiveText(power)}
            </p>
          )}

          <div className="die-picker" role="group" aria-label="Tipo de dado">
            {Object.keys(dieSides).map((k) => (
              <button key={k} type="button" aria-pressed={type === k} onClick={() => setType(k)}>
                {k}
              </button>
            ))}
          </div>

          <div className="dice-fields">
            <label>
              Quantidade
              <input
                type="number"
                min={1}
                max={MAX_DICE}
                className="input-number"
                value={count}
                onChange={(e) => setCount(e.target.value)}
              />
            </label>
            <label>
              {SKILLS.length ? "Atributo ou perícia" : "Atributo"}
              <select className="select" value={attribute} onChange={(e) => setAttribute(e.target.value)}>
                <option value="puro">Nenhum</option>
                {ALL_STATS.map((k) => (
                  <option key={k} value={k}>
                    {STAT_LABELS[k] || k} ({rollModifier(stats[k])})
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
              </select>
            </label>
            <label>
              Bônus
              <input
                type="number"
                className="input-number"
                placeholder="0"
                value={manualMod}
                onChange={(e) => setManualMod(e.target.value)}
              />
            </label>
          </div>

          {isTest && !power && (
            <div className="segmented" role="group" aria-label="Modo da rolagem">
              {MODES.map((m) => (
                <button key={m.id} type="button" aria-pressed={mode === m.id} onClick={() => setMode(m.id)}>
                  {m.label}
                </button>
              ))}
            </div>
          )}

          <div className="dice-actions">
            <button type="button" className="btn-primary dice-roll-btn" onClick={rollSelected} disabled={rolling}>
              {rollLabel}
            </button>
            <button type="button" className="btn-outline" onClick={rollInitiative} title={`Iniciativa: ${system.dice.initiative}`}>
              Iniciativa
            </button>
          </div>

          {sessionId && (
            <label className="dice-secret">
              <input type="checkbox" checked={secret} onChange={(e) => setSecret(e.target.checked)} />
              Rolagem secreta (só você e o mestre veem na mesa)
            </label>
          )}

          <form
            className="dice-formula"
            onSubmit={(e) => {
              e.preventDefault();
              rollText(formula).then(setFormulaError);
            }}
          >
            <label htmlFor="dice-formula">Fórmula livre</label>
            <div>
              <input
                id="dice-formula"
                className="input-new"
                placeholder={`2d6+3 ou d20+${STAT_LABELS[ALL_STATS[0]] || "2"}`}
                value={formula}
                onChange={(e) => {
                  setFormula(e.target.value);
                  setFormulaError("");
                }}
              />
              <button type="submit" className="btn-outline">
                Rolar
              </button>
            </div>
            {formulaError && <p className="error-message">{formulaError}</p>}
          </form>

          <div className="dice-mode">
            <span id="dice-mode-label">Animação dos dados</span>
            <div className="segmented" role="group" aria-labelledby="dice-mode-label">
              {DICE_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  aria-pressed={diceMode === m.id}
                  onClick={() => {
                    setDiceMode(m.id);
                    setDiceModeState(m.id);
                  }}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <button type="button" className="btn-outline dice-sets-btn" onClick={onOpenSets}>
              🎨 Personalizar meus dados{diceSet ? `: ${diceSet.name}` : ""}
            </button>
            {sessionId && diceMode === "3d" && (
              <label className="dice-secret">
                <input
                  type="checkbox"
                  checked={showOthers}
                  onChange={(e) => {
                    setShowOthers(e.target.checked);
                    setShowOthersState(e.target.checked);
                  }}
                />
                Ver na minha tela os dados que os outros rolam
              </label>
            )}
          </div>

          {onCommitSheet && (
            <section className="dice-shortcuts">
              <div className="section-head">
                <h3>Atalhos</h3>
                <button type="button" className="link-btn" onClick={() => setAddingShortcut((v) => !v)}>
                  {addingShortcut ? "Cancelar" : "+ Novo"}
                </button>
              </div>
              {addingShortcut && (
                <form className="dice-shortcut-form" onSubmit={addShortcut}>
                  <input
                    className="input-new"
                    placeholder="Nome, ex.: Espada"
                    aria-label="Nome do atalho"
                    required
                    value={shortcutName}
                    onChange={(e) => setShortcutName(e.target.value)}
                  />
                  <input
                    className="input-new"
                    placeholder="Fórmula, ex.: 1d8+2"
                    aria-label="Fórmula do atalho"
                    required
                    value={shortcutFormula}
                    onChange={(e) => setShortcutFormula(e.target.value)}
                  />
                  <button type="submit" className="btn-primary small">
                    Salvar atalho
                  </button>
                </form>
              )}
              {shortcuts.length === 0 && !addingShortcut && (
                <p className="muted">Guarde aqui os ataques e testes que você mais usa.</p>
              )}
              <ul>
                {shortcuts.map((sc) => (
                  <li key={sc.id}>
                    <button type="button" className="shortcut-btn" onClick={() => rollShortcut(sc)}>
                      <span>{sc.label}</span>
                      <small>
                        {sc.diceString}
                        {sc.modifierAttr && sc.modifierAttr !== "puro"
                          ? ` + ${STAT_LABELS[sc.modifierAttr] || sc.modifierAttr}`
                          : ""}
                      </small>
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => removeShortcut(sc)}
                      aria-label={`Remover atalho ${sc.label}`}
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}

      {tab === "history" && (
        <>
          <input
            className="input-new"
            placeholder="Filtrar, ex.: d20"
            aria-label="Filtrar histórico"
            value={historyFilter}
            onChange={(e) => setHistoryFilter(e.target.value)}
          />
          <ul className="history-list">
            {shownHistory.length === 0 && <li className="muted">Nenhuma rolagem por aqui.</li>}
            {shownHistory.map((r) => (
              <li key={r.id}>
                <span>
                  {r.diceString || "Rolagem"}
                  <small>
                    {(r.results || []).join(", ")}
                    {r.modifier ? ` ${signed(r.modifier)}` : ""} ·{" "}
                    {new Date(r.timestamp).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}
                  </small>
                </span>
                <strong>{r.total}</strong>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
