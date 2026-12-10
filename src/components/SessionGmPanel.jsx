import React, { useEffect, useState } from "react";
import PresentationPacks from "./PresentationPacks";
import RecordingPanel from "./RecordingPanel";
import { ClockFace } from "./TensionClocks";
import UndoButton from "./UndoButton";
import { useGmLibrary } from "../hooks/useGmLibrary";
import { mergeEntry } from "../services/campaignService";
import { TRACK_MODES, availableMedia, startTrack } from "../utils/scenes";
import {
  updateRoundTracker,
  switchSessionMap,
  updateSession,
} from "../services/sessionService";
import { logSessionEvent, subscribeSessionRolls } from "../services/sessionRollService";
import {
  fetchCharacterSheet,
  subscribeCharacterSheet,
  writeCharacterSheet,
} from "../services/characterPatchService";
import {
  normalizeRoundTracker,
  buildTurnOrderFromTokens,
  getCurrentParticipant,
  getGlobalTurnNumber,
  setTurnOrder,
  moveTurnOrderEntry,
} from "../utils/roundTracker";
import { processTurnAdvance, resolveParticipantCharacter } from "../utils/sessionCombatTick";
import { lockedBars, resourceMax, RESOURCES, unlockBar } from "../utils/rampageRules";
import { rollFormula } from "../utils/dice";
import { applyInitiative } from "../utils/roundTracker";
import { statResolver } from "../utils/rampageRules";
import { getRuleRollStats } from "../utils/sheetModel";
import { system } from "../systems";
import { addSheetEffect, askEffect, changeSheetHp, sheetUndoKey } from "../services/combatActions";
import { applyClocks } from "../services/clockService";
import { CLOCK_SIZES, isClock } from "../utils/clocks";
import { notifyError, toast } from "../ui/feedback";
import "./SessionGmPanel.css";

/** Regra especial do sistema sobre o total do teste (no Cataclysm, o Air Break). */
const SPECIAL = system.dice.special?.name || "Regra especial";

export default function SessionGmPanel({
  session,
  sessionId,
  username,
  isGM,
  tokens = [],
  creatures = [],
  onSessionUpdate,
  onEditScenes,
}) {
  const [showPanel, setShowPanel] = useState(false);
  const { images, sounds } = useGmLibrary(username, isGM);
  const [wholeLibrary, setWholeLibrary] = useState(false);
  const [reminderText, setReminderText] = useState("");
  const [reminderTrigger, setReminderTrigger] = useState("round");
  const [reminderAt, setReminderAt] = useState(1);
  const [reminderVisibility, setReminderVisibility] = useState("gm");
  const [clockSize, setClockSize] = useState(6);
  const [clockAuto, setClockAuto] = useState("");
  const [sessionRolls, setSessionRolls] = useState([]);
  const [combatSheets, setCombatSheets] = useState({});
  const [combatLog, setCombatLog] = useState([]);
  const [damageDraft, setDamageDraft] = useState({});
  const [airBreakBanner, setAirBreakBanner] = useState(null);
  const lastAirBreakSeenRef = React.useRef(0);

  const tracker = normalizeRoundTracker(session?.roundTracker);
  const currentParticipant = getCurrentParticipant(tracker);
  const mapSequence = session?.mapSequence || [];
  const currentMapIndex = Number(session?.currentMapIndex) || 0;
  const selectedImageIds = session?.selectedImageIds || [];
  const selectedSoundIds = session?.selectedSoundIds || [];
  const gmUsername = session?.gmUsername;

  useEffect(() => {
    if (!sessionId) return;
    return subscribeSessionRolls(sessionId, setSessionRolls, 30);
  }, [sessionId]);

  const combatTargets = (tracker.turnOrder || [])
    .map((p) => resolveParticipantCharacter(p, tokens, gmUsername))
    .filter((t) => t?.ownerUsername && t.characterId);
  const combatKey = [...new Set(combatTargets.map((t) => `${t.ownerUsername}/${t.characterId}`))].join("|");

  useEffect(() => {
    setCombatSheets({});
    if (!isGM || !showPanel || !combatKey) return;
    const stops = combatKey.split("|").map((key) => {
      const at = key.lastIndexOf("/");
      const owner = key.slice(0, at);
      return subscribeCharacterSheet(owner, key.slice(at + 1), (sheet) =>
        setCombatSheets((prev) => {
          const next = { ...prev };
          if (sheet) next[key] = { ...sheet, _owner: owner };
          else delete next[key];
          return next;
        })
      );
    });
    return () => stops.forEach((stop) => stop());
  }, [isGM, showPanel, combatKey]);

  useEffect(() => {
    if (!isGM) return;
    const ab = session?.lastAirBreak;
    if (!ab?.at || ab.at <= lastAirBreakSeenRef.current) return;
    lastAirBreakSeenRef.current = ab.at;
    setAirBreakBanner(ab);
    setShowPanel(true);
  }, [isGM, session?.lastAirBreak]);

  const applyAirBreakToCharacter = async () => {
    const ab = airBreakBanner || session?.lastAirBreak;
    if (!ab?.ownerUsername || !ab?.characterId) {
      notifyError(`${SPECIAL}: personagem não identificado. Aplique à mão.`);
      return;
    }
    const sheet = await fetchCharacterSheet(ab.ownerUsername, ab.characterId);
    if (!sheet) {
      notifyError("Não foi possível carregar a ficha.");
      return;
    }
    const s = JSON.parse(JSON.stringify(sheet));
    if (!s.bars) s.bars = {};
    for (const key of RESOURCES.filter((r) => r.restOnRest).map((r) => r.key)) {
      const cur = Number(s.bars[key]) || 0;
      s.bars[key] = cur + Math.floor(cur / 2);
    }
    await writeCharacterSheet(ab.ownerUsername, ab.characterId, s);
    await updateSession(sessionId, { lastAirBreak: null });
    setAirBreakBanner(null);
    toast(`${SPECIAL} em ${ab.characterName}: +metade das barras atuais. ${ab.detail || ""}`, "success");
  };

  const dismissAirBreak = async () => {
    setAirBreakBanner(null);
    await updateSession(sessionId, { lastAirBreak: null }).catch(() => {});
  };

  const saveTracker = async (next) => {
    await updateRoundTracker(sessionId, next);
    onSessionUpdate && onSessionUpdate({ ...session, roundTracker: next });
  };

  const checkReminders = (nextTracker, kind) => {
    const value =
      kind === "round"
        ? nextTracker.currentRound
        : getGlobalTurnNumber(nextTracker);
    const due = (nextTracker.reminders || []).filter(
      (r) => !r.fired && r.triggerType === kind && Number(r.triggerAt) === value
    );
    if (due.length === 0) return nextTracker;

    let lastPublicReminder = nextTracker.lastPublicReminder;
    due.forEach((r) => {
      if (r.visibility === "all") {
        lastPublicReminder = { text: r.text, at: Date.now() };
      } else if (isGM) {
        toast(`🔔 ${r.text}`, "info", { duration: 12000 });
      }
    });

    return {
      ...nextTracker,
      lastPublicReminder,
      reminders: nextTracker.reminders.map((r) =>
        due.some((d) => d.id === r.id) ? { ...r, fired: true } : r
      ),
    };
  };

  const applyTurnChange = async (direction) => {
    try {
      const { tracker: advanced, combatLogs } = await processTurnAdvance({
        session,
        tokens,
        direction,
      });
      let next = checkReminders(advanced, "turn");
      if (direction > 0 && next.currentRound > tracker.currentRound) {
        next = checkReminders(next, "round");
        next = applyClocks(next, (r) => r.auto === "round", 1);
      } else if (direction < 0 && next.currentRound < tracker.currentRound) {
        next = checkReminders(next, "round");
      }
      await saveTracker(next);
      if (combatLogs?.length) {
        setCombatLog((prev) => [...combatLogs, ...prev].slice(0, 40));
      }
    } catch (err) {
      console.error(err);
      notifyError("Falha ao avançar turno / aplicar ticks: " + (err?.message || err));
    }
  };

  const changeHp = async (key, sh, sign) => {
    const amount = Math.abs(Number(damageDraft[key]) || 0);
    if (!amount) return notifyError("Digite o valor do dano ou da cura.");
    try {
      await changeSheetHp(sessionId, sh._owner, sh.id, sign * amount);
      setDamageDraft((d) => ({ ...d, [key]: "" }));
    } catch (err) {
      notifyError("Não foi possível aplicar: " + err.message);
    }
  };

  /** Usa a última iniciativa de cada jogador e rola pelos NPCs e por quem não rolou. */
  const orderByInitiative = async () => {
    const order = tracker.turnOrder.length ? tracker.turnOrder : buildTurnOrderFromTokens(tokens, gmUsername);
    if (!order.length) return notifyError("Coloque tokens no mapa primeiro.");
    const rolls = sessionRolls.filter((r) => r.kind === "initiative" && r.timestamp > (tracker.initiativeAt || 0));
    const scores = {};
    for (const p of order) {
      const isPlayer = p.ownerUsername && p.ownerUsername !== gmUsername;
      const rolled = isPlayer && rolls.find((r) => r.roller === p.ownerUsername);
      if (rolled) {
        scores[p.id] = rolled.total;
        continue;
      }
      const sheet = isPlayer ? await fetchCharacterSheet(p.ownerUsername, p.characterId) : null;
      const roll = rollFormula(system.dice.initiative, (name) => statResolver(getRuleRollStats(sheet))(name) ?? 0);
      scores[p.id] = roll.total;
    }
    await saveTracker({ ...applyInitiative({ ...tracker, turnOrder: order }, scores), initiativeAt: Date.now() });
    toast("Ordem de iniciativa definida.", "success");
  };

  /** Destrava uma barra da ficha de um jogador, lendo a ficha mais nova antes de gravar. */
  const unlockSheetBar = async (owner, characterId, res) => {
    try {
      const sheet = await fetchCharacterSheet(owner, characterId);
      if (!sheet) return notifyError("Não foi possível carregar a ficha.");
      await writeCharacterSheet(owner, characterId, unlockBar(sheet, res.key));
      toast(`${res.label} destravada.`, "success");
    } catch (err) {
      notifyError("Não foi possível destravar: " + err.message);
    }
  };

  const addGmEffect = async (owner, characterId) => {
    const effect = await askEffect();
    if (effect) await addSheetEffect(owner, characterId, effect).catch((err) => notifyError("Não foi possível aplicar: " + err.message));
  };

  const syncTurnOrderFromMap = async () => {
    const built = buildTurnOrderFromTokens(tokens, gmUsername);
    let next = setTurnOrder(tracker, built);
    if (built.length > 0 && !currentParticipant) {
      next = { ...next, currentTurnIndex: 0, currentRound: 1 };
    }
    await saveTracker(next);
  };

  const addReminder = async () => {
    const text = reminderText.trim();
    if (!text) return;
    const next = {
      ...tracker,
      reminders: [
        ...(tracker.reminders || []),
        {
          id: `rem-${Date.now()}`,
          text,
          triggerType: reminderTrigger,
          ...(reminderTrigger === "clock" ? { segments: clockSize, filled: 0, auto: clockAuto } : { triggerAt: Number(reminderAt) || 1 }),
          visibility: reminderVisibility,
          fired: false,
        },
      ],
    };
    await saveTracker(next);
    setReminderText("");
  };

  const turnClock = (id, amount) =>
    saveTracker(applyClocks(tracker, (r) => r.id === id, amount)).catch((err) => notifyError("Não foi possível mudar: " + err.message));
  const removeReminder = (id) =>
    saveTracker({ ...tracker, reminders: tracker.reminders.filter((r) => r.id !== id) }).catch((err) => notifyError("Não foi possível tirar: " + err.message));

  const scene = mapSequence[currentMapIndex];
  const sessionImages = wholeLibrary ? images : availableMedia(images, scene?.imageIds, selectedImageIds);
  const sessionSounds = wholeLibrary ? sounds : availableMedia(sounds, scene?.soundIds, selectedSoundIds);
  const music = session?.music;
  const patch = (data) => updateSession(sessionId, data).catch((err) => notifyError("Não foi possível aplicar: " + err.message));

  const showHandout = async (img) => {
    await patch({ handout: { imageId: img.id, at: Date.now() } });
    logSessionEvent(sessionId, "handout", img.name, { visibility: "gm" });
    if (session.campaignId) {
      mergeEntry(session.campaignId, `handout-${img.id}`, { type: "handout", title: img.name, imageId: img.id, at: Date.now() }).catch((err) =>
        notifyError("A imagem apareceu, mas não entrou no mural: " + err.message)
      );
    }
  };

  if (!isGM) return null;

  return (
    <>
      <button
        type="button"
        className="btn-outline"
        onClick={() => setShowPanel((v) => !v)}
        title="Ferramentas do mestre: rodadas, mídia, mapas"
      >
        Ferramentas{airBreakBanner ? ` · ${SPECIAL}!` : ""}
      </button>
      {airBreakBanner && (
        <div
          className="session-airbreak-toast"
          style={{
            position: "fixed",
            bottom: 24,
            right: 24,
            zIndex: 1200,
            maxWidth: 360,
            padding: 14,
            borderRadius: 10,
            background: "rgba(17,17,20,0.95)",
            border: "1px solid rgba(245,158,11,0.55)",
            boxShadow: "0 8px 28px rgba(0,0,0,0.45)",
            color: "var(--text-primary, #fff)",
          }}
        >
          <strong>{SPECIAL}!</strong>
          <div className="muted small" style={{ marginTop: 6 }}>
            {airBreakBanner.characterName} ({airBreakBanner.roller}) — dado {airBreakBanner.d20}, total {airBreakBanner.total}
          </div>
          <div className="muted small">{airBreakBanner.detail}</div>
          <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
            {system.dice.special?.recover && (
              <button type="button" className="btn-primary small" onClick={applyAirBreakToCharacter}>
                Aplicar (metade das barras)
              </button>
            )}
            <button type="button" className="btn-outline small" onClick={dismissAirBreak}>
              Dispensar
            </button>
          </div>
        </div>
      )}
      {showPanel && (
        <div className="session-gm-panel">
          <div className="session-gm-panel-header">
            <strong>Ferramentas do Mestre</strong>
            <button type="button" className="modal-close" onClick={() => setShowPanel(false)}>×</button>
          </div>

          {airBreakBanner && (
            <section className="session-gm-block" style={{ borderColor: "rgba(245,158,11,0.5)" }}>
              <h4>{SPECIAL} (só mestre)</h4>
              <p className="muted small">
                {airBreakBanner.characterName}: total {airBreakBanner.total} (dado {airBreakBanner.d20}). Vale mesmo com crítico.
              </p>
              {system.dice.special?.recover && (
                <button type="button" className="btn-primary small" onClick={applyAirBreakToCharacter}>
                  Aplicar {SPECIAL}
                </button>
              )}
            </section>
          )}

          <section className="session-gm-block">
            <h4>Rodadas e turnos</h4>
            <p className="muted small session-turn-hint">
              Cada jogador na ordem joga uma vez; ao fechar o ciclo, a rodada avança.
            </p>
            <div className="session-turn-summary">
              <span>Rodada <strong>{tracker.currentRound}</strong></span>
              {currentParticipant ? (
                <span className="session-turn-active">
                  Vez de <strong>{currentParticipant.label}</strong>
                  <span className="muted small">
                    {" "}({tracker.currentTurnIndex + 1}/{tracker.turnOrder.length})
                  </span>
                </span>
              ) : (
                <span className="muted small">Nenhum jogador na ordem</span>
              )}
            </div>
            <div className="session-counter-row">
              <button
                type="button"
                className="btn-outline small"
                onClick={() => applyTurnChange(-1)}
                disabled={!tracker.turnOrder.length}
              >
                ← Anterior
              </button>
              <button
                type="button"
                className="btn-primary small"
                onClick={() => applyTurnChange(1)}
                disabled={!tracker.turnOrder.length}
              >
                Próximo turno →
              </button>
            </div>
            <button
              type="button"
              className="btn-outline small fullwidth"
              style={{ marginTop: 6 }}
              onClick={syncTurnOrderFromMap}
            >
              Sincronizar ordem com tokens do mapa
            </button>
            <button type="button" className="btn-outline small fullwidth" style={{ marginTop: 6 }} onClick={orderByInitiative}>
              Ordenar por iniciativa
            </button>
            {tracker.turnOrder.length > 0 && (
              <ol className="session-turn-order-list">
                {tracker.turnOrder.map((p, i) => (
                  <li
                    key={p.id}
                    className={i === tracker.currentTurnIndex ? "session-turn-order-item--active" : ""}
                  >
                    <span className="session-turn-order-label">
                      {i + 1}. {p.label}
                      {p.initiative != null && <span className="chip chip--tiny">{p.initiative}</span>}
                      {p.ownerUsername && p.ownerUsername !== gmUsername && (
                        <span className="muted small"> ({p.ownerUsername})</span>
                      )}
                    </span>
                    <span className="session-turn-order-actions">
                      <button
                        type="button"
                        className="btn-outline small"
                        disabled={i === 0}
                        onClick={async () => saveTracker(moveTurnOrderEntry(tracker, i, -1))}
                        title="Subir"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        className="btn-outline small"
                        disabled={i === tracker.turnOrder.length - 1}
                        onClick={async () => saveTracker(moveTurnOrderEntry(tracker, i, 1))}
                        title="Descer"
                      >
                        ↓
                      </button>
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </section>

          <section className="session-gm-block">
            <h4>Combate (fichas)</h4>
            <ul className="session-combat-list" style={{ listStyle: "none", padding: 0, marginTop: 8 }}>
              {Object.entries(combatSheets).map(([key, sh]) => (
                <li key={key} style={{ marginBottom: 10, padding: 8, background: "rgba(0,0,0,0.2)", borderRadius: 8 }}>
                  <strong>{sh.name}</strong>
                  <UndoButton target={sheetUndoKey(sh._owner, sh.id)} />
                  <div className="muted small">
{RESOURCES.map((r) => `${r.label} ${sh.bars?.[r.key] ?? 0}/${resourceMax(r, sh)}`).join(" · ")}
                  </div>
                  {lockedBars(sh).map(({ res, status }) => (
                    <div key={res.key} className="muted small" style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                      <span>
                        {res.label}: {status}
                      </span>
                      <button type="button" className="btn-outline small" onClick={() => unlockSheetBar(sh._owner, sh.id, res)}>
                        Destravar
                      </button>
                    </div>
                  ))}
                  <div className="muted small">
                    Efeitos: {(sh.effects || []).map((e) => `${e.name}(${e.tickMode || "?"},${e.rounds || "∞"})`).join(", ") || "—"}
                  </div>
                  <div style={{ display: "flex", gap: 6, marginTop: 6, flexWrap: "wrap" }}>
                    <input
                      type="number"
                      className="input-number"
                      style={{ width: 64 }}
                      placeholder="Valor"
                      min={0}
                      value={damageDraft[key] ?? ""}
                      onChange={(e) => setDamageDraft((d) => ({ ...d, [key]: e.target.value }))}
                    />
                    <button
                      type="button"
                      className="btn-danger small"
                      onClick={() => changeHp(key, sh, 1)}
                    >
                      Dano
                    </button>
                    <button type="button" className="btn-success small" onClick={() => changeHp(key, sh, -1)}>
                      Cura
                    </button>
                    <button
                      type="button"
                      className="btn-outline small"
                      onClick={() => addGmEffect(sh._owner, sh.id)}
                    >
                      + Efeito
                    </button>
                  </div>
                </li>
              ))}
              {Object.keys(combatSheets).length === 0 && (
                <li className="muted small">As fichas dos jogadores aparecem aqui depois que você sincronizar a ordem.</li>
              )}
            </ul>
            {combatLog.length > 0 && (
              <div className="muted small" style={{ marginTop: 8 }}>
                <strong>Últimos ticks</strong>
                <ul>
                  {combatLog.slice(0, 8).map((c, i) => (
                    <li key={i}>{c.who} [{c.kind}]: {c.logs.join("; ")}</li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          <section className="session-gm-block">
            <h4>Rolagens da mesa</h4>
            <ul style={{ listStyle: "none", padding: 0, maxHeight: 180, overflow: "auto" }}>
              {sessionRolls.filter((r) => r.kind === "roll" || r.kind === "initiative").map((r) => (
                <li key={r.id} style={{ marginBottom: 6, fontSize: 12 }}>
                  <strong>{r.characterName || r.roller}</strong>: {r.diceString} → <strong>{r.total}</strong>
                  {r.attribute && r.attribute !== "puro" ? ` (${r.attribute})` : ""}
                </li>
              ))}
              {sessionRolls.length === 0 && <li className="muted small">Nenhuma rolagem ainda nesta sessão.</li>}
            </ul>
          </section>

          <RecordingPanel session={session} />

          <section className="session-gm-block">
            <h4>Lembretes</h4>
            <div className="session-reminder-form">
              <input className="input-login" placeholder="Texto do lembrete" value={reminderText} onChange={(e) => setReminderText(e.target.value)} />
              <select className="input-login" value={reminderTrigger} onChange={(e) => setReminderTrigger(e.target.value)}>
                <option value="round">Na rodada</option>
                <option value="turn">No turno global</option>
                <option value="clock">Relógio que enche</option>
              </select>
              {reminderTrigger === "clock" ? (
                <>
                  <select className="input-login" aria-label="Partes do relógio" value={clockSize} onChange={(e) => setClockSize(Number(e.target.value))}>
                    {CLOCK_SIZES.map((n) => (
                      <option key={n} value={n}>
                        {n} partes
                      </option>
                    ))}
                  </select>
                  <select className="input-login" aria-label="Como o relógio enche" value={clockAuto} onChange={(e) => setClockAuto(e.target.value)}>
                    <option value="">Você enche, clicando</option>
                    <option value="round">Uma parte por rodada</option>
                  </select>
                </>
              ) : (
                <input type="number" className="input-login" aria-label="Número da rodada ou do turno" min={1} value={reminderAt} onChange={(e) => setReminderAt(e.target.value)} />
              )}
              <select className="input-login" value={reminderVisibility} onChange={(e) => setReminderVisibility(e.target.value)}>
                <option value="gm">Só mestre</option>
                <option value="all">Todos veem</option>
              </select>
              <button type="button" className="btn-primary small" onClick={addReminder}>Adicionar</button>
            </div>
            <ul className="session-reminder-list">
              {(tracker.reminders || []).map((r) => (
                <li key={r.id} className={`reminder-row ${r.fired ? "fired" : ""}`}>
                  {isClock(r) && <ClockFace segments={r.segments} filled={r.filled} />}
                  <span>
                    {r.text}
                    {isClock(r) ? ` — ${r.filled}/${r.segments}` : ` — ${r.triggerType === "round" ? "rod." : "turno glob."} ${r.triggerAt}`}
                    {r.visibility === "all" ? " (todos)" : " (mestre)"}
                    {r.fired && " ✓"}
                  </span>
                  {isClock(r) && (
                    <>
                      <button type="button" className="btn-outline small" aria-label={`Esvaziar uma parte de ${r.text}`} disabled={!r.filled} onClick={() => turnClock(r.id, -1)}>
                        −
                      </button>
                      <button type="button" className="btn-outline small" aria-label={`Encher uma parte de ${r.text}`} disabled={r.fired} onClick={() => turnClock(r.id, 1)}>
                        +
                      </button>
                    </>
                  )}
                  <button type="button" className="icon-btn" aria-label={`Tirar ${r.text}`} onClick={() => removeReminder(r.id)}>
                    ×
                  </button>
                </li>
              ))}
            </ul>
          </section>

          <section className="session-gm-block">
            <h4>Cenas</h4>
            <select
              className="input-login"
              aria-label="Cena atual"
              value={currentMapIndex}
              onChange={(e) => switchSessionMap(session, Number(e.target.value)).catch((err) => notifyError(err.message))}
            >
              {mapSequence.map((m, i) => (
                <option key={i} value={i}>
                  {i + 1}. {m.name || `Mapa ${i + 1}`}
                </option>
              ))}
            </select>
            <button type="button" className="btn-outline small fullwidth" style={{ marginTop: 6 }} onClick={onEditScenes}>
              Editar cenas
            </button>
          </section>

          <section className="session-gm-block">
            <h4>Apresentações</h4>
            <PresentationPacks username={username} session={session} creatures={creatures} />
          </section>

          <section className="session-gm-block">
            <h4>Músicas, sons e imagens</h4>
            <label className="check-line">
              <input type="checkbox" checked={wholeLibrary} onChange={(e) => setWholeLibrary(e.target.checked)} />
              Mostrar a biblioteca toda
            </label>
            {music && (
              <div className="session-music">
                <span>
                  Tocando: <strong>{sounds.find((x) => x.id === music.soundId)?.name || "trilha"}</strong>
                </span>
                <select className="input-login" aria-label="Quando a trilha terminar" value={music.mode} onChange={(e) => patch({ music: { ...music, mode: e.target.value } })}>
                  {TRACK_MODES.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
                <label>
                  Volume para a mesa
                  <input
                    key={music.at}
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    defaultValue={music.volume}
                    onPointerUp={(e) => patch({ music: { ...music, volume: Number(e.target.value) } })}
                    onKeyUp={(e) => patch({ music: { ...music, volume: Number(e.target.value) } })}
                  />
                </label>
                <button type="button" className="btn-outline small" onClick={() => patch({ music: null })}>
                  Parar com suavidade
                </button>
              </div>
            )}
            {sessionSounds.length === 0 && sessionImages.length === 0 && (
              <p className="muted small">Adicione itens em Imagens e sons, no menu.</p>
            )}
            <ul className="session-media-list">
              {sessionSounds.map((x) => (
                <li key={x.id}>
                  <span>{x.name}</span>
                  <button type="button" className="btn-primary small" onClick={() => patch({ music: startTrack(x.id, music?.mode, music) })}>
                    Trilha
                  </button>
                  <button type="button" className="btn-outline small" title="Toca uma vez por cima da trilha" onClick={() => patch({ soundEffect: { soundId: x.id, at: Date.now() } })}>
                    Efeito
                  </button>
                </li>
              ))}
              {sessionImages.map((img) => (
                <li key={img.id}>
                  <span>{img.name}</span>
                  <button type="button" className="btn-primary small" onClick={() => showHandout(img)}>
                    Mostrar
                  </button>
                </li>
              ))}
            </ul>
            {session?.handout && (
              <button type="button" className="btn-outline small fullwidth" onClick={() => patch({ handout: null })}>
                Fechar a imagem para todos
              </button>
            )}
          </section>
        </div>
      )}
    </>
  );
}
