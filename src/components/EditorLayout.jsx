import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import CharacterSheet from "./CharacterSheet";
import DiceRoller from "./DiceRoller";
import ErrorBoundary from "./ErrorBoundary";
import MapView from "./MapView";
import SessionAlerts from "./SessionAlerts";
import SessionFeed from "./SessionFeed";
import SessionMedia from "./SessionMedia";
import SessionRecorder from "./SessionRecorder";
import Tour from "./Tour";
import VitalsStrip, { VitalBar } from "./VitalsStrip";
import { useSessionFeed } from "../hooks/useSessionFeed";
import { useSessionPresence } from "../hooks/useSessionPresence";
import { requestPause } from "../services/pauseRequest";
import { joinCampaign } from "../services/campaignService";
import { createSession } from "../services/sessionService";
import { switchSystem } from "../services/systemService";
import { isMestreAccount } from "../utils/mestreAccount";
import { RESOURCES, resourceMax, skillCheck, statResolver } from "../utils/rampageRules";
import { buildUpdatedSheet, getEffectiveStats } from "../utils/sheetModel";
import { RollContext } from "../context/RollContext";
import { hasLore, isFromActiveSystem, sheetSystemId, system } from "../systems";
import { confirmDialog, notifyError, toast } from "../ui/feedback";

const SAVE_LABEL = { idle: "Salvo automaticamente", saving: "Salvando…", saved: "Salvo", error: "Erro ao salvar" };
const HP = RESOURCES.find((r) => r.key === "hp");

function useMediaQuery(text) {
  const [matches, setMatches] = useState(() => window.matchMedia(text).matches);
  useEffect(() => {
    const mql = window.matchMedia(text);
    const update = () => setMatches(mql.matches);
    update();
    mql.addEventListener("change", update);
    return () => mql.removeEventListener("change", update);
  }, [text]);
  return matches;
}

function Avatar({ character, className = "" }) {
  const [broken, setBroken] = useState("");
  if (character.image && broken !== character.image) {
    return (
      <img className={`avatar ${className}`} src={character.image} alt="" onError={() => setBroken(character.image)} />
    );
  }
  return (
    <span className={`avatar ${className}`} aria-hidden="true">
      {(character.name || "?").trim().charAt(0).toUpperCase()}
    </span>
  );
}

function SheetHeader({ store, onRequestLevelUp, onRequestRest }) {
  const { sheet, setSheet, commitSheet, saveStatus, saveSheet } = store;
  const [levelOpen, setLevelOpen] = useState(false);
  const [amount, setAmount] = useState(1);
  return (
    <header className="sheet-head">
      <div className="sheet-id">
        <Avatar character={sheet} className="avatar--lg" />
        <div className="sheet-id-text">
          <input
            className="title-input"
            aria-label="Nome do personagem"
            value={sheet.name}
            onChange={(e) => setSheet({ ...sheet, name: e.target.value })}
            onBlur={() => saveSheet()}
          />
          <div className="sheet-meta">
            <button type="button" className="chip" aria-expanded={levelOpen} onClick={() => setLevelOpen((o) => !o)}>
              Nível {sheet.level || 1}
            </button>
            {levelOpen && (
              <span className="level-pop">
                <input
                  type="number"
                  className="input-number"
                  min={1}
                  max={20}
                  value={amount}
                  aria-label="Quantos níveis subir"
                  onChange={(e) => setAmount(Math.max(1, Math.min(20, Math.floor(Number(e.target.value) || 1))))}
                />
                <button type="button" className="btn-primary small" onClick={() => onRequestLevelUp(amount)}>
                  Subir {amount > 1 ? `${amount} níveis` : "de nível"}
                </button>
              </span>
            )}
            <button
              type="button"
              className={`chip ${sheet.isMain ? "chip--on" : ""}`}
              aria-pressed={!!sheet.isMain}
              title="Fichas principais aparecem primeiro na lista"
              onClick={() => commitSheet({ ...sheet, isMain: !sheet.isMain })}
            >
              Principal
            </button>
            <button type="button" className="chip" data-tour="rest" onClick={onRequestRest}>
              Descansar
            </button>
            <button
              type="button"
              className={`chip ${sheet.shelved ? "chip--on" : ""}`}
              data-tour="shelve"
              aria-pressed={!!sheet.shelved}
              title="Fichas engavetadas saem da lista principal, sem serem apagadas"
              onClick={() => commitSheet({ ...sheet, shelved: !sheet.shelved })}
            >
              {sheet.shelved ? "Tirar da gaveta" : "Engavetar"}
            </button>
            <span className={`save-status save-status--${saveStatus}`} role="status">
              {SAVE_LABEL[saveStatus]}
            </span>
          </div>
        </div>
      </div>
      <VitalsStrip sheet={sheet} />
    </header>
  );
}

function CharacterList({ store, characters, onDelete, onPicked }) {
  const { loading, selectedId, selectCharacter, sheet } = store;
  if (loading) {
    return (
      <div className="skeleton-list" role="status" aria-label="Carregando fichas">
        <i />
        <i />
      </div>
    );
  }
  return (
    <ul className="char-list">
      {characters.map((item) => {
        const c = item.id === sheet.id ? sheet : item;
        return (
          <li key={item.id} className={`char-card ${selectedId === item.id ? "is-selected" : ""}`}>
            <button
              type="button"
              className="char-card-main"
              aria-current={selectedId === item.id}
              onClick={() => {
                selectCharacter(item.id);
                onPicked();
              }}
            >
              <Avatar character={c} />
              <span className="char-card-text">
                <strong>{c.name || "Sem nome"}</strong>
                <small>
                  Nível {c.level || 1}
                  {c.isMain ? "" : " · Familiar"}
                </small>
                {HP && (
                  <VitalBar
                    compact
                    label={HP.label}
                    color={HP.color}
                    value={Number(c.bars?.hp) || 0}
                    max={Number(resourceMax(HP, c)) || 0}
                  />
                )}
              </span>
            </button>
            <button
              type="button"
              className="icon-btn char-card-delete"
              onClick={() => onDelete(c)}
              aria-label={`Apagar ${c.name || "ficha"}`}
            >
              ×
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export default function EditorLayout({
  sessionId,
  username,
  store,
  tour,
  themeToggle,
  levelUpPulse,
  onLogout,
  onCreate,
  onDelete,
  onRequestRest,
  onActivateFocus,
  onConvertFocus,
  onRequestLevelUp,
  onUndoLevelUp,
  onCopySheet,
  onOpenImportExport,
  onOpenSessionWizard,
}) {
  const navigate = useNavigate();
  const { sheet, setSheet, commitSheet, saveSheet, loading } = store;
  const characters = store.characters.filter(isFromActiveSystem);
  const foreign = store.characters.filter((c) => !isFromActiveSystem(c));
  const effectiveStats = useMemo(() => getEffectiveStats(sheet), [sheet]);
  const { session, isGM, feed } = useSessionFeed(sessionId, username);
  useSessionPresence(sessionId, username, !!session);
  const [content, setContent] = useState(sessionId ? "map" : "sheet");
  const [side, setSide] = useState("dice"); // painel direito: "dice" | "feed"
  const [mobile, setMobile] = useState("main"); // no celular, um painel por vez: "menu" | "main" | "side"
  const [creatingSession, setCreatingSession] = useState(false);
  const isMobile = useMediaQuery("(max-width: 980px)");
  const canGm = isMestreAccount(username);
  const hasSheet = !!sheet.id;
  const shelved = characters.filter((c) => c.shelved);

  const campaignId = session && !session.shelved && !isGM ? session.campaignId : "";
  useEffect(() => {
    if (campaignId) joinCampaign(campaignId, username).catch((err) => console.warn("Campanha não registrada:", err));
  }, [campaignId, username]);

  const feedVisible = !!sessionId && side === "feed" && (!isMobile || mobile === "side");
  const lastAt = feed.at(-1)?.timestamp || 0;
  const [seenAt, setSeenAt] = useState(() => Date.now());
  useEffect(() => {
    if (feedVisible) setSeenAt(Date.now());
  }, [feedVisible, lastAt]);
  const unread = feedVisible ? 0 : feed.filter((e) => e.timestamp > seenAt && e.roller !== username).length;

  const diceRef = useRef(null);
  const diceVisible = side === "dice" && (!isMobile || mobile === "side");
  /** Rola o dado de uma habilidade. Devolve false se ainda houver dados rolando. */
  const rollAbility = (formula, title) => {
    if (diceRef.current.isRolling()) return false;
    diceRef.current.roll(formula, `${title || "Habilidade"}: ${formula}`).then((roll) => {
      if (roll?.error) notifyError(roll.error);
      else if (roll && !diceVisible) toast(`${title || "Habilidade"}: ${roll.total} (${formula})`, "success");
    });
    return true;
  };
  const rollCheck = async (options) => {
    const roll = await diceRef.current.rollCheck(options);
    if (roll && !diceVisible) toast(`${roll.label}: ${roll.total}`, "success");
  };
  const rollFromSheet = {
    resolve: statResolver(effectiveStats),
    rollText: rollAbility,
    rollAttribute: (key) => rollCheck({ attributeKey: key }),
    rollSkill: (key) => rollCheck(skillCheck(key, sheet)),
  };
  const rollRequest = (request) => {
    const wanted = characters.find((c) => c.id === request.characters?.[username]);
    const who = wanted && wanted.id !== sheet.id ? buildUpdatedSheet(wanted) : sheet;
    return rollCheck({
      attributeKey: request.attribute,
      bonus: request.skill ? skillCheck(request.skill, who).bonus : 0,
      rollMode: request.mode,
      title: request.title,
      who,
      requestId: request.id,
      gmOnly: request.secret,
    });
  };

  /** Uma ficha só é aberta com as regras em que foi feita, para os campos dela não se misturarem. */
  const openForeign = async (c) => {
    const ok = await confirmDialog(`Trocar de sistema para abrir "${c.name || "Sem nome"}"?`, {
      message: "Ela foi feita com outras regras. A página recarrega com o sistema dela.",
      confirmLabel: "Trocar e recarregar",
    });
    if (!ok) return;
    await saveSheet();
    switchSystem(sheetSystemId(c)).catch((err) => notifyError(err.message));
  };

  const quickSession = async () => {
    setCreatingSession(true);
    try {
      navigate("/session/" + (await createSession(username)));
    } catch (err) {
      notifyError("Erro ao criar sessão: " + err.message);
      setCreatingSession(false);
    }
  };

  const show = (panel, view) => {
    setMobile(panel);
    if (panel === "main" && view) setContent(view);
    if (panel === "side" && view) setSide(view);
    if (isMobile) window.scrollTo({ top: 0 });
  };

  const leaveSession = () => navigate("/", { replace: true });

  const navItems = [
    { id: "menu", label: "Menu", icon: "☰", active: mobile === "menu", go: () => show("menu") },
    {
      id: "sheet",
      label: "Ficha",
      icon: "👤",
      active: mobile === "main" && content === "sheet",
      go: () => show("main", "sheet"),
    },
    sessionId && {
      id: "map",
      label: "Mapa",
      icon: "🗺️",
      active: mobile === "main" && content === "map",
      go: () => show("main", "map"),
    },
    {
      id: "dice",
      label: "Dados",
      icon: "🎲",
      active: mobile === "side" && side === "dice",
      go: () => show("side", "dice"),
    },
    sessionId && {
      id: "feed",
      label: "Mesa",
      icon: "💬",
      badge: unread,
      active: mobile === "side" && side === "feed",
      go: () => show("side", "feed"),
    },
  ].filter(Boolean);

  return (
    <div className={`shell ${content === "map" ? "shell--map" : ""}`} data-mobile={mobile}>
      {sessionId && (
        <SessionAlerts
          sessionId={sessionId}
          session={session}
          isGM={isGM}
          username={username}
          feed={feed}
          onRollRequest={rollRequest}
        />
      )}
      {sessionId && (
        <SessionRecorder
          sessionId={sessionId}
          session={session}
          username={username}
          name={isGM ? "Mestre" : hasSheet ? `${sheet.name} (${username})` : username}
        />
      )}
      {!sessionId && !loading && tour.phase !== "closed" && <Tour tour={tour} onShow={show} />}
      <aside className="shell-panel shell-menu">
        <div className="brand">
          <div>
            <strong>{system.name}</strong>
            <span>{username}</span>
          </div>
          {themeToggle}
        </div>
        <section>
          <div className="section-head">
            <h2>Fichas</h2>
            <button type="button" className="btn-primary small" onClick={() => onCreate()}>
              + Nova
            </button>
          </div>
          <CharacterList
            store={store}
            characters={characters.filter((c) => !c.shelved || c.id === store.selectedId)}
            onDelete={onDelete}
            onPicked={() => show("main", "sheet")}
          />
          {canGm ? (
            <button type="button" className="menu-item" data-tour="bestiary" onClick={() => navigate("/bestiario")}>
              Bestiário{shelved.length > 0 && ` (${shelved.length})`}
            </button>
          ) : (
            shelved.length > 0 && (
              <details className="menu-more">
                <summary>Engavetadas ({shelved.length})</summary>
                <CharacterList store={store} characters={shelved} onDelete={onDelete} onPicked={() => show("main", "sheet")} />
              </details>
            )
          )}
          {foreign.length > 0 && (
            <details className="menu-more">
              <summary>De outros sistemas ({foreign.length})</summary>
              {foreign.map((c) => (
                <button key={c.id} type="button" className="menu-item" onClick={() => openForeign(c)}>
                  {c.name || "Sem nome"}
                </button>
              ))}
            </details>
          )}
        </section>
        <section>
          <h2>Sessão</h2>
          {sessionId ? (
            <>
              {!isGM && (
                <button type="button" className="menu-item" onClick={() => requestPause(sessionId)}>
                  Pedir pausa (anônimo)
                </button>
              )}
              <button type="button" className="menu-item" onClick={leaveSession}>
                Sair da sessão
              </button>
              <SessionMedia session={session?.shelved && !isGM ? null : session} isGM={isGM} />
            </>
          ) : (
            <button type="button" className="menu-item" data-tour="join" onClick={() => navigate("/join")}>
              Sessões abertas
            </button>
          )}
          <button type="button" className="menu-item" data-tour="campaigns" onClick={() => navigate("/campanhas")}>
            Campanhas
          </button>
          {canGm && (
            <button type="button" className="menu-item" onClick={() => navigate("/gravacoes")}>
              Gravações
            </button>
          )}
          {canGm && !sessionId && (
            <>
              <button type="button" className="menu-item" onClick={quickSession} disabled={creatingSession}>
                {creatingSession ? "Criando…" : "Criar sessão rápida"}
              </button>
              <button type="button" className="menu-item" data-tour="prepare" onClick={() => onOpenSessionWizard()}>
                Preparar sessão
              </button>
            </>
          )}
        </section>
        <section>
          <h2>Consulta</h2>
          <button type="button" className="menu-item" onClick={() => navigate("/regras")}>
            Regras
          </button>
          <button type="button" className="menu-item" data-tour="systems" onClick={() => navigate("/sistemas")}>
            Sistemas de regras
          </button>
          {hasLore && (
            <button type="button" className="menu-item" onClick={() => navigate("/lore")}>
              Lore
            </button>
          )}
          <button type="button" className="menu-item" onClick={() => navigate("/notas")}>
            Notas de perfil
          </button>
          <button type="button" className="menu-item" onClick={() => navigate("/biblioteca")}>
            Imagens e sons
          </button>
          {!sessionId && (
            <button type="button" className="menu-item" data-tour="tour" onClick={tour.open}>
              Tour de novidades
            </button>
          )}
        </section>
        <details className="menu-more">
          <summary>Importar, exportar e duplicar</summary>
          <button type="button" className="menu-item" onClick={() => onOpenImportExport("import")}>
            Importar ficha
          </button>
          <button type="button" className="menu-item" onClick={() => onOpenImportExport("export")} disabled={!hasSheet}>
            Exportar ficha
          </button>
          <button type="button" className="menu-item" onClick={onCopySheet} disabled={!hasSheet}>
            Copiar ficha
          </button>
          <button
            type="button"
            className="menu-item"
            disabled={!hasSheet}
            onClick={() => onCreate({ ...sheet, systemId: sheetSystemId(sheet), name: `${sheet.name} (cópia)`, isMain: false, createdAt: Date.now() })}
          >
            Duplicar ficha
          </button>
        </details>
        <button type="button" className="menu-item menu-item--quiet" onClick={onLogout}>
          Sair da conta
        </button>
      </aside>

      <main className={`shell-panel shell-main ${levelUpPulse ? "editor--levelup-pulse" : ""}`}>
        {sessionId && (
          <div className="segmented shell-main-tabs" role="tablist">
            <button type="button" role="tab" aria-selected={content === "map"} onClick={() => setContent("map")}>
              Mapa
            </button>
            <button type="button" role="tab" aria-selected={content === "sheet"} onClick={() => setContent("sheet")}>
              Ficha
            </button>
          </div>
        )}
        {sessionId && content === "map" && (
          <ErrorBoundary onReset={leaveSession}>
            <MapView
              sessionId={sessionId}
              embedded
              onBack={leaveSession}
              creatures={shelved}
              onOpenSheet={(id) => {
                store.selectCharacter(id);
                show("main", "sheet");
              }}
            />
          </ErrorBoundary>
        )}
        {content === "sheet" && hasSheet && (
          <div className="view-enter" key={sheet.id}>
            <SheetHeader store={store} onRequestLevelUp={onRequestLevelUp} onRequestRest={onRequestRest} />
            <RollContext value={rollFromSheet}>
              <CharacterSheet
                sheet={sheet}
                effectiveStats={effectiveStats}
                onUpdateSheet={setSheet}
                onSave={() => saveSheet()}
                username={username}
                characterId={sheet.id}
                onRequestRest={onRequestRest}
                onRollAbility={rollAbility}
                onActivateFocus={onActivateFocus}
                onConvertFocus={onConvertFocus}
                onUndoLevelUp={onUndoLevelUp}
              />
            </RollContext>
          </div>
        )}
        {content === "sheet" && !hasSheet && !loading && characters.length === 0 && (
          <div className="empty">
            <h2>Crie seu primeiro personagem</h2>
            <p>Comece com uma ficha em branco ou traga uma que você já exportou.</p>
            <div>
              <button type="button" className="btn-primary" onClick={() => onCreate()}>
                Criar ficha
              </button>
              <button type="button" className="btn-outline" onClick={() => onOpenImportExport("import")}>
                Importar ficha
              </button>
            </div>
          </div>
        )}
      </main>

      <aside className="shell-panel shell-side">
        {sessionId && (
          <div className="segmented" role="tablist">
            <button type="button" role="tab" aria-selected={side === "dice"} onClick={() => setSide("dice")}>
              Dados
            </button>
            <button type="button" role="tab" aria-selected={side === "feed"} onClick={() => setSide("feed")}>
              Mesa{unread > 0 && <span className="badge">{unread}</span>}
            </button>
          </div>
        )}
        {/* Os dois ficam montados para não perder a rolagem nem o texto ao alternar. */}
        <div hidden={side !== "dice"}>
          <DiceRoller
            ref={diceRef}
            sheet={sheet}
            effectiveStats={effectiveStats}
            onCommitSheet={hasSheet ? commitSheet : null}
            username={username}
            sessionId={sessionId}
          />
        </div>
        {sessionId && (
          <div hidden={side !== "feed"}>
            <SessionFeed
              sessionId={sessionId}
              feed={feed}
              username={username}
              sheet={sheet}
              stats={effectiveStats}
              isGM={isGM}
              visible={feedVisible}
            />
          </div>
        )}
      </aside>

      <nav className="bottom-nav" aria-label="Seções">
        {navItems.map((item) => (
          <button key={item.id} type="button" aria-current={item.active ? "page" : undefined} onClick={item.go}>
            <span aria-hidden="true">{item.icon}</span>
            {item.label}
            {item.badge > 0 && <span className="badge">{item.badge}</span>}
          </button>
        ))}
      </nav>
    </div>
  );
}
