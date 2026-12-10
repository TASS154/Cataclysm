import React, { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { Navigate, Route, Routes, useLocation, useNavigate, useParams } from "react-router-dom";
import { useTheme } from "./hooks/useTheme";
import { useCharacters } from "./hooks/useCharacters";
import { useTour } from "./hooks/useTour";
import ThemeToggle from "./components/ThemeToggle";
import EditorLayout from "./components/EditorLayout";
import LoginPage from "./pages/LoginPage";
import ImportExportModal from "./components/ImportExportModal";
import RecordingArchiver from "./components/RecordingArchiver";
import LevelUpRitual from "./components/LevelUpRitual";
import CreateSessionWizard from "./components/CreateSessionWizard";
import FeedbackHost from "./ui/FeedbackHost";
import { confirmDialog, notifyError, openDialog, toast } from "./ui/feedback";
import { UserProvider } from "./context/UserContext";
import { purgeExpiredSessions } from "./services/sessionService";
import { logSessionEvent } from "./services/sessionRollService";
import { forgetLogin, hasRememberedLogin, restoreLogin } from "./services/authService";
import { isMestreAccount } from "./utils/mestreAccount";
import { applyLongRest, applyShortRest, MAX_INSPIRATION, focusActiveText, getFocus, withFocus } from "./utils/sheetModel";
import {
  CORE_STATS,
  FOCUS,
  EMPTY_STATS,
  applyLevelUpHp,
  needsInitialStatBeforeLevelUp,
  undoLastLevelUp,
} from "./utils/rampageRules";
import { buildExportPayload, normalizeAbilities, normalizeTraits } from "./utils/sheetIO";
import { refreshActiveSystem } from "./services/systemService";
import { hasLore, isFromActiveSystem, system } from "./systems";
import "./RPGPlayerEditor.css";
import "./components/LevelUpRitual.css";
import "./styles/app.css";
import "./components/SceneEditor.css";
import "./components/SessionAlerts.css";

const RulesPage = lazy(() => import("./pages/RulesPage"));
const LorePage = lazy(() => import("./pages/LorePage"));
const NotesPage = lazy(() => import("./pages/NotesPage"));
const GmLibraryPage = lazy(() => import("./pages/GmLibraryPage"));
const JoinPage = lazy(() => import("./pages/JoinPage"));
const CampaignsPage = lazy(() => import("./pages/CampaignsPage"));
const CampaignPage = lazy(() => import("./pages/CampaignPage"));
const BestiaryPage = lazy(() => import("./pages/BestiaryPage"));
const RecordingsPage = lazy(() => import("./pages/RecordingsPage"));
const DiceSetsPage = lazy(() => import("./pages/DiceSetsPage"));
const SystemsPage = lazy(() => import("./pages/SystemsPage"));
const SystemEditorPage = lazy(() => import("./pages/SystemEditorPage"));

const LEVEL_UP_PULSE_MS = 900;

function SessionLayout(props) {
  const { sessionId } = useParams();
  return <EditorLayout key={sessionId} {...props} sessionId={sessionId} />;
}

export default function App() {
  const [username, setUsername] = useState("");
  const [restoring, setRestoring] = useState(hasRememberedLogin);
  const [theme, toggleTheme] = useTheme(username);
  const store = useCharacters(username);
  const tour = useTour(username);
  const { sheet, setSheet, sheetRef, commitSheet, characters, replaceCharacter, createCharacter } = store;

  const [importExport, setImportExport] = useState({ open: false, mode: "export" });
  const [wizard, setWizard] = useState(null); // { campaignId } com o assistente aberto
  const [levelUpPulse, setLevelUpPulse] = useState(false);
  const [levelUpRitual, setLevelUpRitual] = useState(null); // { from, to } | null
  const levelUpTimerRef = useRef(null);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (!hasRememberedLogin()) return;
    restoreLogin()
      .then((name) => name && setUsername(name))
      .catch((err) => notifyError("Não foi possível reconectar: " + err.message))
      .finally(() => setRestoring(false));
  }, []);

  useEffect(() => {
    if (!username) return;
    purgeExpiredSessions().catch((err) => console.warn("Falha ao limpar sessões expiradas:", err));
  }, [username]);

  useEffect(() => {
    refreshActiveSystem()
      .then((changed) => {
        if (!changed) return;
        toast(`As regras de ${system.name} foram atualizadas.`, "info", {
          duration: 20000,
          action: { label: "Recarregar", onClick: () => window.location.reload() },
        });
      })
      .catch((err) => console.warn("Não foi possível conferir as regras:", err));
  }, []);

  useEffect(() => {
    setWizard(null);
    setImportExport((s) => (s.open ? { ...s, open: false } : s));
  }, [location.pathname]);

  useEffect(() => {
    const name = username && sheet.id ? String(sheet.name || "").trim() || "Ficha" : "";
    document.title = name ? `${name} · ${system.name}` : system.name;
  }, [username, sheet.id, sheet.name]);

  const handleLogout = async () => {
    await store.saveSheet();
    forgetLogin();
    setUsername("");
    navigate("/");
  };

  const handleDelete = async (character) => {
    const ok = await confirmDialog(`Apagar "${character.name || "Sem nome"}"?`, {
      message: "Dá para desfazer logo em seguida, enquanto o aviso estiver na tela.",
      confirmLabel: "Apagar ficha",
      danger: true,
    });
    if (!ok) return;
    try {
      const restore = await store.deleteCharacter(character.id);
      toast("Ficha apagada.", "info", {
        duration: 10000,
        action: {
          label: "Desfazer",
          onClick: () => restore().catch((err) => notifyError("Não foi possível restaurar: " + err.message)),
        },
      });
    } catch (err) {
      notifyError("Erro ao apagar: " + err.message);
    }
  };

  const handleCreate = async (data) => {
    try {
      await createCharacter({
        name: `Nova ficha ${characters.length + 1}`,
        isMain: !characters.some(isFromActiveSystem),
        ...data,
      });
    } catch (err) {
      notifyError("Erro ao criar ficha: " + err.message);
    }
  };

  const requestRest = async () => {
    const kind = await openDialog({
      title: "Descansar",
      choices: [
        { value: "short", label: "Descanso curto", hint: "Recupera parte das barras", tone: "outline" },
        {
          value: "long",
          label: "Descanso longo",
          hint: `Recupera tudo e remove efeitos.${FOCUS.inspiration ? ` Se já estiver bem, ganha ${FOCUS.inspiration}.` : ""}`,
        },
      ],
    });
    if (!kind) return;
    const before = sheetRef.current;
    const next = kind === "long" ? applyLongRest(before) : applyShortRest(before);
    commitSheet(next);
    const had = getFocus(before);
    const has = getFocus(next);
    const gained = has.inspiration > had.inspiration;
    const label = kind === "long" ? "Descanso longo" : "Descanso curto";
    toast(gained ? `${label}: +1 ${FOCUS.inspiration} (${has.inspiration} de ${MAX_INSPIRATION}).` : `${label} aplicado.`, "success");
    if (gained && FOCUS.certainty && has.inspiration >= MAX_INSPIRATION && has.certainty === 0) convertFocus();
  };

  const convertFocus = async () => {
    const convert = await confirmDialog(`Trocar ${MAX_INSPIRATION} de ${FOCUS.inspiration} por 1 de ${FOCUS.certainty}?`, {
      message: `O próximo teste dá ${FOCUS.certaintyValue} automático. Você também pode trocar depois, na aba Info.`,
      confirmLabel: "Trocar",
    });
    if (!convert) return;
    commitSheet((s) => {
      const focus = getFocus(s);
      if (focus.inspiration < MAX_INSPIRATION || focus.certainty > 0) return s;
      return withFocus(s, { certainty: 1, inspiration: focus.inspiration - MAX_INSPIRATION });
    });
  };

  const activateFocus = (kind) => {
    const current = sheetRef.current;
    const focus = getFocus(current);
    if (current.pendingRollPower) {
      toast("Já há um poder ativo para o próximo teste.");
      return;
    }
    if (focus[kind] <= 0) return;
    commitSheet({ ...withFocus(current, { ...focus, [kind]: focus[kind] - 1 }), pendingRollPower: kind });
    toast(
      focusActiveText(kind),
      "success"
    );
  };

  const requestLevelUp = (amount = 1) => {
    if (needsInitialStatBeforeLevelUp(sheet)) {
      notifyError("Defina o atributo inicial na aba Info antes do primeiro level-up.");
      return;
    }
    const from = Number(sheet.level) || 1;
    const to = from + Math.max(1, Math.min(20, Math.floor(Number(amount) || 1)));
    clearTimeout(levelUpTimerRef.current);
    setLevelUpPulse(true);
    levelUpTimerRef.current = setTimeout(() => {
      setLevelUpPulse(false);
      setLevelUpRitual({ from, to });
    }, LEVEL_UP_PULSE_MS);
  };

  const confirmLevelUp = ({ deltas, fisDelta, chosenInitial, rolls, gain: rolledGain, gains }) => {
    if (!levelUpRitual) return;
    const s = JSON.parse(JSON.stringify(sheetRef.current));
    s.stats = s.stats || { ...EMPTY_STATS };
    s.characterInfo = s.characterInfo || {};
    if (chosenInitial && CORE_STATS.includes(chosenInitial)) s.characterInfo.initialStat = chosenInitial;
    Object.entries(deltas || {}).forEach(([k, v]) => {
      s.stats[k] = (Number(s.stats[k]) || 0) + (Number(v) || 0);
    });
    s.level = levelUpRitual.from;
    const { sheet: leveled, snapshot } = applyLevelUpHp(s, levelUpRitual.from, levelUpRitual.to, {
      fisDelta,
      rolls,
      gain: rolledGain,
      gains,
    });
    snapshot.deltas = { ...(deltas || {}) };
    leveled.levelUpHistory = [...(leveled.levelUpHistory || []), snapshot];
    setLevelUpRitual(null);
    commitSheet(leveled);
    const sessionId = location.pathname.match(/^\/session\/([^/]+)/)?.[1];
    if (sessionId) logSessionEvent(sessionId, "level", `${leveled.name} chegou ao nível ${leveled.level}.`, { roller: username });
    toast(`${leveled.name} chegou ao nível ${leveled.level}!`, "success");
  };

  const handleUndoLevelUp = async () => {
    const ok = await confirmDialog("Desfazer o último level-up?", {
      message: "Pontos, vida e nível voltam ao estado anterior.",
      confirmLabel: "Desfazer",
      danger: true,
    });
    if (!ok) return;
    const result = undoLastLevelUp(sheetRef.current);
    if (!result.ok) notifyError(result.error || "Não foi possível desfazer.");
    else commitSheet(result.sheet);
  };

  const handleCopySheet = async () => {
    const payload = buildExportPayload(sheetRef.current, ["mecanica", "narrativa", "personalizacao"]);
    try {
      await navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
      toast("Ficha copiada.", "success");
    } catch (err) {
      notifyError("Não foi possível copiar: " + err.message);
    }
  };

  const handleImportConfirmed = useCallback(
    async (prepared, { action = "new" } = {}) => {
      const data = {
        ...prepared,
        abilities: normalizeAbilities(prepared.abilities || []),
        traits: normalizeTraits(prepared.traits || []),
      };
      if (action === "overwrite" && data.id) await replaceCharacter(data);
      else await createCharacter(data);
    },
    [replaceCharacter, createCharacter]
  );

  const loading = (
    <div className="app-loading" role="status">
      <span className="app-spinner" /> Carregando…
    </div>
  );

  if (restoring) return loading;

  if (!username) {
    return (
      <UserProvider username="">
        <ThemeToggle theme={theme} onToggle={toggleTheme} />
        <Suspense fallback={loading}>
          <Routes>
            <Route path="/regras" element={<RulesPage />} />
            {hasLore && <Route path="/lore" element={<LorePage />} />}
            <Route path="*" element={<LoginPage onLogin={setUsername} />} />
          </Routes>
        </Suspense>
        <FeedbackHost />
      </UserProvider>
    );
  }

  // Na tela principal o botão de tema fica no menu, para não cobrir o painel de dados.
  const inShell = location.pathname === "/" || location.pathname.startsWith("/session/");
  const openWizard = (campaignId = "") => setWizard({ campaignId });
  const layoutProps = {
    themeToggle: <ThemeToggle theme={theme} onToggle={toggleTheme} />,
    username,
    store,
    tour,
    levelUpPulse,
    onLogout: handleLogout,
    onCreate: handleCreate,
    onDelete: handleDelete,
    onRequestRest: requestRest,
    onActivateFocus: activateFocus,
    onConvertFocus: convertFocus,
    onRequestLevelUp: requestLevelUp,
    onUndoLevelUp: handleUndoLevelUp,
    onCopySheet: handleCopySheet,
    onOpenImportExport: (mode) => setImportExport({ open: true, mode }),
    onOpenSessionWizard: openWizard,
  };

  return (
    <UserProvider username={username}>
      {isMestreAccount(username) && <RecordingArchiver username={username} />}
      {!inShell && <ThemeToggle theme={theme} onToggle={toggleTheme} />}
      <Suspense fallback={loading}>
        <Routes>
          <Route path="/regras" element={<RulesPage />} />
          {hasLore && <Route path="/lore" element={<LorePage />} />}
          <Route path="/notas" element={<NotesPage />} />
          <Route path="/biblioteca" element={<GmLibraryPage />} />
          <Route path="/" element={<EditorLayout sessionId={null} {...layoutProps} />} />
          <Route path="/session/:sessionId" element={<SessionLayout {...layoutProps} />} />
          <Route path="/join" element={<JoinPage />} />
          <Route path="/campanhas" element={<CampaignsPage onNewSession={openWizard} />} />
          <Route path="/campanhas/:campaignId" element={<CampaignPage onNewSession={openWizard} />} />
          <Route path="/bestiario" element={<BestiaryPage store={store} onDelete={handleDelete} />} />
          {isMestreAccount(username) && <Route path="/gravacoes" element={<RecordingsPage />} />}
          <Route path="/dados" element={<DiceSetsPage />} />
          <Route path="/sistemas" element={<SystemsPage onBeforeSwitch={store.saveSheet} />} />
          <Route path="/sistemas/:systemId" element={<SystemEditorPage onBeforeSwitch={store.saveSheet} />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
      <ImportExportModal
        open={importExport.open}
        mode={importExport.mode}
        onClose={() => setImportExport((s) => ({ ...s, open: false }))}
        sheet={sheet}
        characters={characters}
        onImportConfirmed={handleImportConfirmed}
      />
      {levelUpRitual && (
        <LevelUpRitual
          key={`${levelUpRitual.from}-${levelUpRitual.to}`}
          open
          fromLevel={levelUpRitual.from}
          toLevel={levelUpRitual.to}
          baseStats={sheet.stats}
          sheet={sheet}
          initialStat={sheet.characterInfo?.initialStat || ""}
          requireInitialInInfo={false}
          onInitialStatChange={(stat) =>
            setSheet((prev) => ({ ...prev, characterInfo: { ...prev.characterInfo, initialStat: stat } }))
          }
          onConfirm={confirmLevelUp}
          onCancel={() => setLevelUpRitual(null)}
        />
      )}
      {wizard && isMestreAccount(username) && (
        <CreateSessionWizard
          onClose={() => setWizard(null)}
          username={username}
          campaignId={wizard.campaignId}
          creatures={characters.filter((c) => c.shelved && isFromActiveSystem(c))}
          onCreated={(id) => {
            setWizard(null);
            navigate("/session/" + id);
          }}
        />
      )}
      <FeedbackHost />
    </UserProvider>
  );
}
