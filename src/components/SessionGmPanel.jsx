import React, { useEffect, useState } from "react";
import { subscribeGmLibrary } from "../services/gmLibraryService";
import {
  updateRoundTracker,
  switchSessionMap,
  updateSession,
} from "../services/sessionService";
import { subscribeSessionRolls } from "../services/sessionRollService";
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
import { normalizeEffect, resourceMax, RESOURCES } from "../utils/rampageRules";
import { rollFormula, attributeResolver } from "../utils/dice";
import { applyInitiative } from "../utils/roundTracker";
import { STAT_LABELS } from "../utils/rampageRules";
import { system } from "../systems";
import { notifyError, openDialog, toast } from "../ui/feedback";
import "./SessionGmPanel.css";

export default function SessionGmPanel({
  session,
  sessionId,
  username,
  isGM,
  tokens = [],
  onSessionUpdate,
}) {
  const [showPanel, setShowPanel] = useState(false);
  const [images, setImages] = useState([]);
  const [sounds, setSounds] = useState([]);
  const [reminderText, setReminderText] = useState("");
  const [reminderTrigger, setReminderTrigger] = useState("round");
  const [reminderAt, setReminderAt] = useState(1);
  const [reminderVisibility, setReminderVisibility] = useState("gm");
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
    if (!username || !isGM) return;
    const u1 = subscribeGmLibrary(username, "images", setImages);
    const u2 = subscribeGmLibrary(username, "sounds", setSounds);
    return () => {
      u1 && u1();
      u2 && u2();
    };
  }, [username, isGM]);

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
      notifyError("Air Break: personagem não identificado. Aplique manualmente (dano ×2,5 + metade das barras atuais).");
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
    toast(`Air Break aplicado em ${ab.characterName}: +metade das barras atuais (lembrete: dano ×2,5).`, "success");
  };

  const dismissAirBreak = async () => {
    setAirBreakBanner(null);
    await updateSession(sessionId, { lastAirBreak: null }).catch(() => {});
  };

  const sessionImages = images.filter((i) => selectedImageIds.includes(i.id));
  const sessionSounds = sounds.filter((s) => selectedSoundIds.includes(s.id));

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

  const applyGmDamage = async (owner, characterId, amount) => {
    const sheet = await fetchCharacterSheet(owner, characterId);
    if (!sheet) return;
    const s = JSON.parse(JSON.stringify(sheet));
    if (!s.bars) s.bars = {};
    const hp = RESOURCES.find((r) => r.key === "hp");
    const current = Number(s.bars.hp) || 0;
    const next = current - (Number(amount) || 0);
    // Cura não passa do máximo, mas não tira PV extra que o personagem já tinha.
    s.bars.hp = Math.max(0, amount < 0 ? Math.min(next, Math.max(current, Number(resourceMax(hp, s)) || 0)) : next);
    await writeCharacterSheet(owner, characterId, s);
  };

  const changeHp = async (key, sh, sign) => {
    const amount = Math.abs(Number(damageDraft[key]) || 0);
    if (!amount) return notifyError("Digite o valor do dano ou da cura.");
    try {
      await applyGmDamage(sh._owner, sh.id, sign * amount);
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
      const roll = rollFormula(system.dice.initiative, (name) => attributeResolver(sheet?.stats, STAT_LABELS)(name) ?? 0);
      scores[p.id] = roll.total;
    }
    await saveTracker({ ...applyInitiative({ ...tracker, turnOrder: order }, scores), initiativeAt: Date.now() });
    toast("Ordem de iniciativa definida.", "success");
  };

  const addGmEffect = async (owner, characterId) => {
    const form = await openDialog({
      title: "Adicionar efeito",
      fields: [
        { name: "name", label: "Nome", placeholder: "Envenenado", required: true },
        {
          name: "tickMode",
          label: "Quando age",
          defaultValue: "turnEnd",
          options: [
            { value: "turnStart", label: "Início do turno" },
            { value: "turnEnd", label: "Fim do turno" },
            { value: "round", label: "Fim da rodada" },
          ],
        },
        { name: "damage", label: "Dano por vez", type: "number", min: 0, defaultValue: 0 },
        { name: "rounds", label: "Duração (0 = até remover)", type: "number", min: 0, defaultValue: 3 },
      ],
    });
    if (!form) return;
    const { name, tickMode } = form;
    const damage = Number(form.damage) || 0;
    const rounds = Number(form.rounds) || 0;
    const sheet = await fetchCharacterSheet(owner, characterId);
    if (!sheet) return;
    const s = JSON.parse(JSON.stringify(sheet));
    s.effects = [...(s.effects || []), normalizeEffect({ id: Date.now(), name, damage, rounds, tickMode })];
    await writeCharacterSheet(owner, characterId, s);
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
          triggerAt: Number(reminderAt) || 1,
          visibility: reminderVisibility,
          fired: false,
        },
      ],
    };
    await saveTracker(next);
    setReminderText("");
  };

  const showHandout = async (url) => {
    await saveTracker({
      ...tracker,
      activeHandoutUrl: url,
      activeHandoutAt: Date.now(),
    });
  };

  const clearHandout = async () => {
    await saveTracker({
      ...tracker,
      activeHandoutUrl: "",
    });
  };

  const broadcastSound = async (url) => {
    await saveTracker({
      ...tracker,
      activeSoundUrl: url,
      activeSoundAt: Date.now(),
    });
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
        Ferramentas{airBreakBanner ? " · Air Break!" : ""}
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
          <strong>Air Break!</strong>
          <div className="muted small" style={{ marginTop: 6 }}>
            {airBreakBanner.characterName} ({airBreakBanner.roller}) — d20 {airBreakBanner.d20}, total {airBreakBanner.total}
          </div>
          <div className="muted small">{airBreakBanner.detail}</div>
          <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
            <button type="button" className="btn-primary small" onClick={applyAirBreakToCharacter}>
              Aplicar (metade das barras)
            </button>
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
              <h4>Air Break (só mestre)</h4>
              <p className="muted small">
                {airBreakBanner.characterName}: total {airBreakBanner.total} (d20 {airBreakBanner.d20}). Aplica mesmo com crítico.
              </p>
              <button type="button" className="btn-primary small" onClick={applyAirBreakToCharacter}>
                Aplicar Air Break
              </button>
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
                  <div className="muted small">
{RESOURCES.map((r) => `${r.label} ${sh.bars?.[r.key] ?? 0}/${resourceMax(r, sh)}`).join(" · ")}
                  </div>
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
              {sessionRolls.filter((r) => r.kind !== "chat").map((r) => (
                <li key={r.id} style={{ marginBottom: 6, fontSize: 12 }}>
                  <strong>{r.characterName || r.roller}</strong>: {r.diceString} → <strong>{r.total}</strong>
                  {r.attribute && r.attribute !== "puro" ? ` (${r.attribute})` : ""}
                </li>
              ))}
              {sessionRolls.length === 0 && <li className="muted small">Nenhuma rolagem ainda nesta sessão.</li>}
            </ul>
          </section>

          <section className="session-gm-block">
            <h4>Lembretes</h4>
            <div className="session-reminder-form">
              <input className="input-login" placeholder="Texto do lembrete" value={reminderText} onChange={(e) => setReminderText(e.target.value)} />
              <select className="input-login" value={reminderTrigger} onChange={(e) => setReminderTrigger(e.target.value)}>
                <option value="round">Na rodada</option>
                <option value="turn">No turno global</option>
              </select>
              <input type="number" className="input-login" min={1} value={reminderAt} onChange={(e) => setReminderAt(e.target.value)} />
              <select className="input-login" value={reminderVisibility} onChange={(e) => setReminderVisibility(e.target.value)}>
                <option value="gm">Só mestre</option>
                <option value="all">Todos veem</option>
              </select>
              <button type="button" className="btn-primary small" onClick={addReminder}>Adicionar</button>
            </div>
            <ul className="session-reminder-list">
              {(tracker.reminders || []).map((r) => (
                <li key={r.id} className={r.fired ? "fired" : ""}>
                  {r.text} — {r.triggerType === "round" ? "rod." : "turno glob."} {r.triggerAt}
                  {r.visibility === "all" ? " (todos)" : " (mestre)"}
                  {r.fired && " ✓"}
                </li>
              ))}
            </ul>
          </section>

          {mapSequence.length > 1 && (
            <section className="session-gm-block">
              <h4>Cenas ({mapSequence.length})</h4>
              <select
                className="input-login"
                value={currentMapIndex}
                onChange={(e) => switchSessionMap(sessionId, Number(e.target.value), mapSequence)}
              >
                {mapSequence.map((m, i) => (
                  <option key={i} value={i}>{m.name || `Mapa ${i + 1}`}</option>
                ))}
              </select>
            </section>
          )}

          {(sessionImages.length > 0 || sessionSounds.length > 0) && (
            <section className="session-gm-block">
              <h4>Mídia da sessão</h4>
              {sessionImages.length > 0 && (
                <div className="session-media-actions">
                  {sessionImages.map((img) => (
                    <button key={img.id} type="button" className="btn-primary small" onClick={() => showHandout(img.url)}>
                      🖼 {img.name}
                    </button>
                  ))}
                  <button type="button" className="btn-outline small" onClick={clearHandout}>Fechar handout</button>
                </div>
              )}
              {sessionSounds.length > 0 && (
                <div className="session-media-actions">
                  {sessionSounds.map((s) => (
                    <button key={s.id} type="button" className="btn-primary small" onClick={() => broadcastSound(s.url)}>
                      🔊 {s.name}
                    </button>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </>
  );
}

/** Imagem que o mestre mostra para todos; cada jogador pode fechar a sua. */
export function SessionHandoutOverlay({ session }) {
  const { activeHandoutUrl: url, activeHandoutAt: at } = session?.roundTracker || {};
  const [closedAt, setClosedAt] = useState(null);
  const open = !!url && closedAt !== (at || url);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && setClosedAt(at || url);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, at, url]);

  if (!open) return null;
  return (
    <div className="session-handout-overlay" onClick={() => setClosedAt(at || url)}>
      <img src={url} alt="Imagem mostrada pelo mestre" className="session-handout-img" />
      <button type="button" className="btn-outline session-handout-close">Fechar</button>
    </div>
  );
}

/** Lembrete público para jogadores */
export function SessionPublicReminder({ session }) {
  const pub = session?.roundTracker?.lastPublicReminder;
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!pub?.text || Date.now() - pub.at > 8000) return;
    setVisible(true);
    const t = setTimeout(() => setVisible(false), 8000);
    return () => clearTimeout(t);
  }, [pub?.at, pub?.text]);

  if (!visible || !pub?.text) return null;
  return (
    <div className="session-public-reminder" key={pub.at}>
      🔔 {pub.text}
    </div>
  );
}
