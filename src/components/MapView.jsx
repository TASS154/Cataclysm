import React, { useEffect, useState, useRef } from "react";
import { notifyError, confirmDialog, toast } from "../ui/feedback";
import { useParams, useNavigate } from "react-router-dom";
import { collection, getDocs } from "firebase/firestore";
import { db } from "../config/firebase";
import { useUser } from "../context/UserContext";
import {
  subscribeSession,
  subscribeTokens,
  updateToken,
  addToken,
  updateSession,
  deleteToken,
  subscribeAreas,
  addArea,
  updateArea,
  deleteArea,
  updateFogCells,
  closeSession,
  openShelvedSession,
  shelveSession,
  showAwards,
} from "../services/sessionService";
import NotesPanel from "./NotesPanel";
import SessionGmPanel from "./SessionGmPanel";
import SceneEditor from "./SceneEditor";
import AddTokenDialog from "./AddTokenDialog";
import { useGmLibrary, useLibraryUrl } from "../hooks/useGmLibrary";
import { addGmLibraryItem } from "../services/gmLibraryService";
import { normalizeScene } from "../utils/scenes";
import { getCurrentParticipant, normalizeRoundTracker } from "../utils/roundTracker";
import {
  cellsForCircle,
  cellsForDiameter,
  translateCells,
  tokenFootprint,
  computeVisibleCells,
} from "../utils/mapAreas";
import { reevaluateZoneEffectsForToken, applyZoneEffectToTokensInArea } from "../utils/zoneEffects";
import {
  canUseMakuCircle,
  MAKU_CIRCLE_DEFAULT_COLOR,
  MAKU_CIRCLE_NAME,
} from "../utils/userPersonalizations";
import MapToken from "./MapToken";
import TokenMenu from "./TokenMenu";
import ObjectDialog from "./ObjectDialog";
import ObjectEditor from "./ObjectEditor";
import { ReactionBar } from "./Reactions";
import TensionClocks from "./TensionClocks";
import AskTestDialog from "./AskTestDialog";
import { fitsSession } from "../systems";
import { requestPause } from "../services/pauseRequest";
import { isNpcToken } from "../services/combatActions";
import { updateObject } from "../services/objectService";
import { presentToken } from "../services/presentationService";
import { canSeeObject } from "../utils/loot";
import { sessionPlayers } from "../utils/sessionPlayers";
import { useMapViewport } from "../hooks/useMapViewport";
import { subscribeCharacterSheet } from "../services/characterPatchService";
import { RESOURCES, resourceMax } from "../utils/rampageRules";
import "./MapView.css";

const CELL = 40;
const PING_MS = 2600;
const HP = RESOURCES.find((r) => r.key === "hp");

/** Um único caminho SVG para muitas células, no lugar de um elemento por célula. */
const cellsPath = (cells) => (cells || []).map((c) => `M${c.x} ${c.y}h1v1h-1z`).join("");
const cellKey = (c) => `${c.x},${c.y}`;

/** `objects` são as coisas pegáveis da sessão; `taker` é quem recebe o que for pego: { username, characterId, name }. */
export default function MapView({
  embedded = false,
  onBack,
  sessionId: sessionIdProp,
  creatures = [],
  objects = [],
  openObjectId = "",
  onOpenObject,
  taker,
  onWhisper,
  onOpenSheet,
}) {
  const { sessionId: paramSessionId } = useParams();
  const sessionId = sessionIdProp ?? paramSessionId;
  const navigate = useNavigate();
  const { username } = useUser() || {};
  const [session, setSession] = useState(null);
  const [tokens, setTokens] = useState([]);
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState({ tokenId: null, startX: 0, startY: 0, gridX: 0, gridY: 0 });
  const dragEndPosRef = useRef({ x: 0, y: 0 });
  const [showJoinOverlay, setShowJoinOverlay] = useState(false);
  const [showAddOwnToken, setShowAddOwnToken] = useState(false);
  const [myCharacters, setMyCharacters] = useState([]);
  const [showGmAddToken, setShowGmAddToken] = useState(false);
  const [showGmSettings, setShowGmSettings] = useState(false);
  const [editMapW, setEditMapW] = useState("");
  const [editMapH, setEditMapH] = useState("");
  const [editBgUrl, setEditBgUrl] = useState("");
  const [joinColor, setJoinColor] = useState("#6b7280");
  const [tokenMenu, setTokenMenu] = useState({ tokenId: null, x: 0, y: 0 });
  const [rulerMode, setRulerMode] = useState(false);
  const [rulerPoints, setRulerPoints] = useState([]);
  const [allAreas, setAllAreas] = useState([]);
  const [areaTool, setAreaTool] = useState(null);
  const [areaDraft, setAreaDraft] = useState([]);
  const [areaName, setAreaName] = useState("");
  const [areaColor, setAreaColor] = useState("#6366f1");
  const [areaDraftCenter, setAreaDraftCenter] = useState(null);
  const [showAreaNameModal, setShowAreaNameModal] = useState(false);
  const [coneAngleDeg, setConeAngleDeg] = useState(90);
  const [showNotesOverlay, setShowNotesOverlay] = useState(false);
  const [areaRadius, setAreaRadius] = useState("3");
  const [areaAnchorTokenId, setAreaAnchorTokenId] = useState("");
  const [areaZoneMode, setAreaZoneMode] = useState("none");
  const [areaZoneTick, setAreaZoneTick] = useState("turnEnd");
  const [areaZoneDamage, setAreaZoneDamage] = useState("0");
  const [areaZoneName, setAreaZoneName] = useState("");
  const [areaExcludeTokenIds, setAreaExcludeTokenIds] = useState([]);
  const [areaKind, setAreaKind] = useState("area");
  const [makuCircleMode, setMakuCircleMode] = useState(false);
  const [makuCircleRadius, setMakuCircleRadius] = useState("6");
  const [fogMode, setFogMode] = useState(false);
  const [fogDraft, setFogDraft] = useState(null); // { add: bool, cells: Map } enquanto pinta
  const [sheets, setSheets] = useState({});
  const [ping, setPing] = useState(null);
  const [sceneDraft, setSceneDraft] = useState(null); // cenas em edição, ou null com o editor fechado
  const [askingTest, setAskingTest] = useState(null); // jogadores já marcados, ou null com o diálogo fechado
  const [objectDraft, setObjectDraft] = useState(null); // objeto em edição
  const [movingObject, setMovingObject] = useState(""); // id do objeto que espera um clique no mapa
  const [revealing, setRevealing] = useState(null); // objeto escondido para o qual se pede um teste
  const areaGeomRef = useRef(null);
  const coneDraftRef = useRef(null);
  const mapRef = useRef(null);
  const activePointerIdRef = useRef(null);
  const dragMetaRef = useRef({ startX: 0, startY: 0, moved: false });

  const sessionReady = !!session;
  const library = useGmLibrary(username, sceneDraft !== null);
  const libraryBackground = useLibraryUrl(session?.gmUsername, "images", session?.backgroundImageId);

  useEffect(() => {
    if (!sessionId) return;
    const unsub = subscribeSession(
      sessionId,
      (data) => {
        if (!data) setError("Sessão não encontrada ou encerrada.");
        else {
          setError("");
          setSession(data);
        }
      },
      (err) => {
        setError("Erro ao carregar sessão: " + (err?.message || "desconhecido"));
        setSession(null);
      }
    );
    return () => unsub && unsub();
  }, [sessionId]);

  useEffect(() => {
    if (!sessionId || !sessionReady) return;
    return subscribeTokens(sessionId, setTokens);
  }, [sessionId, sessionReady]);

  useEffect(() => {
    if (!sessionId || !sessionReady) return;
    return subscribeAreas(sessionId, setAllAreas);
  }, [sessionId, sessionReady]);

  const isGM = session && username === session.gmUsername;
  const canMakuCircle = canUseMakuCircle(username);
  const currentMapIndex = Number(session?.currentMapIndex) || 0;
  // Áreas criadas antes das cenas não têm mapIndex e valem para todas.
  const areas = allAreas.filter((a) => a.mapIndex == null || a.mapIndex === currentMapIndex);
  const visibleTokens = tokens.filter(
    (t) => (Number(t.mapIndex) || 0) === currentMapIndex
  );
  const myTokens = visibleTokens.filter((t) => t.ownerUsername === username);
  const hasMyToken = myTokens.length > 0;

  const toolActive = rulerMode || !!areaTool || makuCircleMode || fogMode || !!movingObject;
  const viewport = useMapViewport((session?.mapWidth || 20) * CELL, (session?.mapHeight || 15) * CELL, !toolActive);

  // Vida nos tokens: o mestre vê a de todos; o jogador, só a dos próprios.
  const sheetKeys = [
    ...new Set(
      visibleTokens
        .filter((t) => (isGM || t.ownerUsername === username) && t.characterId && !String(t.characterId).startsWith("npc-"))
        .map((t) => `${t.ownerUsername}/${t.characterId}`)
    ),
  ]
    .sort()
    .join("|");
  useEffect(() => {
    if (!sheetKeys) return;
    const stops = sheetKeys.split("|").map((key) => {
      const at = key.lastIndexOf("/");
      return subscribeCharacterSheet(key.slice(0, at), key.slice(at + 1), (sheet) =>
        setSheets((prev) => ({ ...prev, [key]: sheet }))
      );
    });
    return () => stops.forEach((stop) => stop());
  }, [sheetKeys]);

  const tokenHealth = (token) => {
    if (!isGM && token.ownerUsername !== username) return null;
    const sheet = sheets[`${token.ownerUsername}/${token.characterId}`];
    if (sheet && HP) return { value: Number(sheet.bars?.hp) || 0, max: Number(resourceMax(HP, sheet)) || 0 };
    return token.maxHp ? { value: Number(token.hp) || 0, max: token.maxHp } : null;
  };

  const tokenEffects = (token) => {
    if (!isGM && token.ownerUsername !== username) return [];
    return (isNpcToken(token) ? token.effects : sheets[`${token.ownerUsername}/${token.characterId}`]?.effects) || [];
  };

  const lastPing = session?.lastPing;
  useEffect(() => {
    if (!lastPing?.at || Date.now() - lastPing.at > PING_MS) return;
    setPing(lastPing);
    const t = setTimeout(() => setPing(null), PING_MS);
    return () => clearTimeout(t);
  }, [lastPing?.at]); // eslint-disable-line react-hooks/exhaustive-deps -- só um novo aviso conta

  useEffect(() => {
    if (!username || !session) return;
    if (isGM || hasMyToken || session.shelved) {
      setShowJoinOverlay(false);
      return;
    }
    getDocs(collection(db, "users", username, "characters")).then((snap) => {
      setMyCharacters(snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((c) => !c.shelved && fitsSession(c, session)));
      setShowJoinOverlay(true);
    });
  }, [username, session, isGM, hasMyToken]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      setShowJoinOverlay(false);
      setShowAddOwnToken(false);
      setShowGmAddToken(false);
      setShowGmSettings(false);
      setShowAreaNameModal(false);
      setShowNotesOverlay(false);
      setTokenMenu({ tokenId: null, x: 0, y: 0 });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    setShowJoinOverlay(false);
    setShowAddOwnToken(false);
    setShowGmAddToken(false);
    setShowGmSettings(false);
    setShowAreaNameModal(false);
    setShowNotesOverlay(false);
    setTokenMenu({ tokenId: null, x: 0, y: 0 });
  }, [sessionId]);

  const ensureMyCharactersLoaded = async () => {
    if (!username) return;
    if (myCharacters.length > 0) return;
    const snap = await getDocs(collection(db, "users", username, "characters"));
    setMyCharacters(snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((c) => !c.shelved && fitsSession(c, session)));
  };

  const handlePickCharacterInMap = async (character) => {
    if (!session) return;
    const centerX = Math.floor(session.mapWidth / 2);
    const centerY = Math.floor(session.mapHeight / 2);
    await addToken(sessionId, {
      ownerUsername: username,
      characterId: character.id,
      characterName: character.name || "Personagem",
      x: centerX,
      y: centerY,
      color: joinColor,
      image: String(character.image || "").startsWith("http") ? character.image : "",
      mapIndex: currentMapIndex,
    });
    if (showJoinOverlay) setShowJoinOverlay(false);
    if (showAddOwnToken) setShowAddOwnToken(false);
  };

  const handleRemoveToken = async (tokenId) => {
    setTokenMenu({ tokenId: null, x: 0, y: 0 });
    await deleteToken(sessionId, tokenId).catch(console.error);
  };

  const closeTokenMenu = () => setTokenMenu({ tokenId: null, x: 0, y: 0 });

  const openTokenMenu = (token, x, y) => {
    if (!canEditTokenColor(token)) return;
    setTokenMenu({ tokenId: token.id, x, y });
  };

  const duplicateToken = async (token) => {
    const base = String(token.characterName || "Token").replace(/ \d+$/, "");
    const copies = tokens.filter((t) => String(t.characterName || "").replace(/ \d+$/, "") === base).length;
    await addToken(sessionId, {
      ...token,
      characterId: "npc-" + Date.now(),
      characterName: `${base} ${copies + 1}`,
      x: Math.min((session.mapWidth || 20) - 1, token.x + 1),
      hp: token.maxHp,
    }).catch((err) => notifyError(err.message));
    setTokenMenu({ tokenId: null, x: 0, y: 0 });
  };

  const moveToken = async (token, x, y) => {
    try {
      await updateToken(sessionId, token.id, { x, y });
      await reevaluateZoneEffectsForToken({ token: { ...token, x, y }, areas, gmUsername: session.gmUsername });
    } catch (err) {
      notifyError("Não foi possível mover: " + err.message);
    }
  };

  const copyInvite = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/session/${sessionId}`);
      toast("Link da sessão copiado.", "success");
    } catch {
      notifyError(`Não foi possível copiar. O código da sessão é ${sessionId}`);
    }
  };

  const paintFog = (e, start) => {
    const cell = getCellFromEvent(e);
    if (!cell) return;
    setFogDraft((draft) => {
      if (!start && !draft) return draft;
      const covered = (session.fogCells || []).some((c) => cellKey(c) === cellKey(cell));
      const next = start ? { add: !covered, cells: new Map() } : draft;
      // Liga a última célula à atual: num arraste rápido o navegador pula pontos.
      const from = next.last || cell;
      const steps = Math.max(Math.abs(cell.x - from.x), Math.abs(cell.y - from.y));
      if (!start && steps === 0) return draft;
      const cells = new Map(next.cells);
      for (let i = 0; i <= steps; i++) {
        const t = steps ? i / steps : 0;
        const c = { x: Math.round(from.x + (cell.x - from.x) * t), y: Math.round(from.y + (cell.y - from.y) * t) };
        cells.set(cellKey(c), c);
      }
      return { ...next, cells, last: cell };
    });
  };

  const commitFog = () => {
    if (!fogDraft) return;
    const rest = (session.fogCells || []).filter((c) => !fogDraft.cells.has(cellKey(c)));
    const fog = fogDraft.add ? [...rest, ...fogDraft.cells.values()] : rest;
    setSession((prev) => ({ ...prev, fogCells: fog }));
    setFogDraft(null);
    updateFogCells(sessionId, fog).catch((err) => notifyError("Não foi possível salvar a névoa: " + err.message));
  };

  const coverAll = (cover) => {
    const w = session.mapWidth || 20;
    const cells = cover ? Array.from({ length: w * (session.mapHeight || 15) }, (_, i) => ({ x: i % w, y: Math.floor(i / w) })) : [];
    updateFogCells(sessionId, cells).catch((err) => notifyError(err.message));
  };

  const getCellFromEvent = (e) => {
    if (!mapRef.current || !session) return null;
    const rect = mapRef.current.getBoundingClientRect();
    const mapW = session.mapWidth || 20;
    const mapH = session.mapHeight || 15;
    const cellX = Math.floor(((e.clientX - rect.left) / rect.width) * mapW);
    const cellY = Math.floor(((e.clientY - rect.top) / rect.height) * mapH);
    if (cellX < 0 || cellX >= mapW || cellY < 0 || cellY >= mapH) return null;
    return { x: cellX, y: cellY };
  };

  const placeMakuCircle = async (centerCell) => {
    if (!sessionId || !session || !canMakuCircle || !centerCell) return;
    const gridW = session.mapWidth || 20;
    const gridH = session.mapHeight || 15;
    const r = Math.max(0.5, Number(makuCircleRadius) || 6);
    const built = cellsForCircle(centerCell, r, gridW, gridH);
    await addArea(sessionId, {
      name: MAKU_CIRCLE_NAME,
      type: "circleRadius",
      cells: built.cells,
      color: MAKU_CIRCLE_DEFAULT_COLOR,
      center: built.center,
      radius: built.radius,
      anchoredTo: null,
      zoneEffect: null,
      kind: "area",
      mapIndex: currentMapIndex,
    });
    setMakuCircleMode(false);
  };

  const handlePing = (e) => {
    if (toolActive || e.target.closest(".map-token")) return;
    const cell = getCellFromEvent(e);
    if (cell) updateSession(sessionId, { lastPing: { ...cell, by: username, at: Date.now(), mapIndex: currentMapIndex } }).catch(console.error);
  };

  const handleMapClick = async (e) => {
    if (viewport.wasDragged()) return;
    if (!rulerMode && !areaTool && !makuCircleMode && !fogMode && (e.target.closest(".map-token") || e.target.closest(".map-token-menu"))) return;
    if (rulerMode) {
      const cell = getCellFromEvent(e);
      if (!cell) return;
      setRulerPoints((p) => (p.length >= 2 ? [cell] : [...p, cell]));
      return;
    }
    if (!session) return;
    const cell = getCellFromEvent(e);
    if (!cell) return;
    const gridW = session.mapWidth || 20;
    const gridH = session.mapHeight || 15;
    if (makuCircleMode && canMakuCircle) {
      await placeMakuCircle(cell);
      return;
    }
    if (fogMode) return; // a névoa é pintada arrastando
    if (movingObject) {
      setMovingObject("");
      updateObject(sessionId, movingObject, { ...cell, mapIndex: currentMapIndex }).catch((err) => notifyError("Não foi possível mover: " + err.message));
      return;
    }
    if (!areaTool || !isGM) return;
    if (areaTool === "object" || areaTool === "chest") {
      setObjectDraft({ kind: areaTool === "chest" ? "chest" : "item", ...cell, mapIndex: currentMapIndex });
      setAreaTool(null);
      return;
    }
    if (areaTool === "freeform") {
      setAreaDraft((prev) => {
        const has = prev.some((c) => c.x === cell.x && c.y === cell.y);
        if (has) return prev.filter((c) => !(c.x === cell.x && c.y === cell.y));
        return [...prev, { x: cell.x, y: cell.y }];
      });
      return;
    }
    if (areaTool === "circle") {
      if (!areaDraftCenter) {
        setAreaDraftCenter(cell);
        return;
      }
      const built = cellsForDiameter(areaDraftCenter, cell, gridW, gridH);
      areaGeomRef.current = { center: built.center, radius: built.radius };
      setAreaDraft(built.cells);
      setAreaDraftCenter(null);
      setShowAreaNameModal(true);
      return;
    }
    if (areaTool === "circleRadius") {
      const anchor = visibleTokens.find((t) => t.id === areaAnchorTokenId);
      const center = anchor
        ? { x: tokenFootprint(anchor).cx, y: tokenFootprint(anchor).cy }
        : cell;
      const r = Math.max(0.5, Number(areaRadius) || 3);
      const built = cellsForCircle(center, r, gridW, gridH);
      areaGeomRef.current = {
        center: built.center,
        radius: built.radius,
        anchoredTo: anchor ? { type: "token", id: anchor.id } : null,
      };
      setAreaDraft(built.cells);
      setShowAreaNameModal(true);
      return;
    }
    if (areaTool === "wall" || areaTool === "table") {
      setAreaDraft((prev) => {
        const has = prev.some((c) => c.x === cell.x && c.y === cell.y);
        if (has) return prev.filter((c) => !(c.x === cell.x && c.y === cell.y));
        return [...prev, { x: cell.x, y: cell.y }];
      });
      setAreaKind(areaTool);
      return;
    }
    if (areaTool === "cone") {
      if (!areaDraftCenter) {
        setAreaDraftCenter(cell);
        return;
      }
      const dx = cell.x - areaDraftCenter.x;
      const dy = cell.y - areaDraftCenter.y;
      const len = Math.sqrt(dx * dx + dy * dy) || 1;
      coneDraftRef.current = { ox: areaDraftCenter.x, oy: areaDraftCenter.y, dx, dy, len };
      const angleRad = (coneAngleDeg * Math.PI) / 180 / 2;
      const ux = dx / len;
      const uy = dy / len;
      const cells = [];
      for (let x = 0; x < gridW; x++) {
        for (let y = 0; y < gridH; y++) {
          const px = x - areaDraftCenter.x;
          const py = y - areaDraftCenter.y;
          const dist = Math.sqrt(px * px + py * py);
          if (dist <= 0.5) { cells.push({ x, y }); continue; }
          const dot = (px * ux + py * uy) / dist;
          if (dot >= Math.cos(angleRad) && dist <= len + 0.5) cells.push({ x, y });
        }
      }
      setAreaDraft(cells);
      setAreaDraftCenter(null);
      setShowAreaNameModal(true);
    }
  };

  const recomputeConeDraft = (angleDeg) => {
    const d = coneDraftRef.current;
    if (!d || !session) return;
    const gridW = session.mapWidth || 20;
    const gridH = session.mapHeight || 15;
    const len = d.len;
    const ux = d.dx / len;
    const uy = d.dy / len;
    const angleRad = (angleDeg * Math.PI) / 180 / 2;
    const cells = [];
    for (let x = 0; x < gridW; x++) {
      for (let y = 0; y < gridH; y++) {
        const px = x - d.ox;
        const py = y - d.oy;
        const dist = Math.sqrt(px * px + py * py);
        if (dist <= 0.5) { cells.push({ x, y }); continue; }
        const dot = (px * ux + py * uy) / dist;
        if (dot >= Math.cos(angleRad) && dist <= len + 0.5) cells.push({ x, y });
      }
    }
    setAreaDraft(cells);
  };

  const finishFreeformArea = () => {
    if (areaDraft.length === 0) return;
    setShowAreaNameModal(true);
  };

  const saveArea = async (e) => {
    e.preventDefault();
    if (areaDraft.length === 0) return;
    const geom = areaGeomRef.current || {};
    const excludeTokenIds = Array.isArray(areaExcludeTokenIds) ? [...areaExcludeTokenIds] : [];
    const excludeOwnerUsernames = [
      ...new Set(
        visibleTokens
          .filter((t) => excludeTokenIds.includes(t.id) && t.ownerUsername)
          .map((t) => t.ownerUsername)
      ),
    ];
    let zoneEffect = null;
    if (areaZoneMode === "continuous") {
      zoneEffect = {
        mode: "continuous",
        continuous: { kind: "damage", amount: Number(areaZoneDamage) || 0 },
        statusTemplate: null,
        excludeTokenIds,
        excludeOwnerUsernames,
      };
    } else if (areaZoneMode === "status") {
      zoneEffect = {
        mode: "status",
        continuous: null,
        statusTemplate: {
          name: areaZoneName || areaName || "Efeito de área",
          damage: Number(areaZoneDamage) || 0,
          rounds: 0,
          tickMode: areaZoneTick,
        },
        excludeTokenIds,
        excludeOwnerUsernames,
      };
    }
    const kind = ["wall", "table"].includes(areaTool) ? areaTool : areaKind || "area";
    const areaPayload = {
      name: areaName || (kind === "wall" ? "Parede" : "Área"),
      type: areaTool,
      cells: areaDraft,
      color: areaColor,
      center: geom.center || null,
      radius: geom.radius ?? null,
      anchoredTo: geom.anchoredTo || null,
      zoneEffect,
      kind,
      mapIndex: currentMapIndex,
    };
    const newId = await addArea(sessionId, areaPayload);
    if (zoneEffect && newId) {
      const created = { ...areaPayload, id: newId };
      await applyZoneEffectToTokensInArea({
        area: created,
        tokens: visibleTokens,
        allAreas: [...areas, created],
        gmUsername: session.gmUsername,
      }).catch(console.error);
    }
    setAreaDraft([]);
    setAreaName("");
    setAreaTool(null);
    setAreaZoneMode("none");
    setAreaZoneDamage("0");
    setAreaZoneName("");
    setAreaExcludeTokenIds([]);
    setShowAreaNameModal(false);
    coneDraftRef.current = null;
    areaGeomRef.current = null;
  };

  const nudgeArea = async (area, dx, dy) => {
    const nextCells = translateCells(area.cells, dx, dy, gridW, gridH);
    const center = area.center
      ? { x: area.center.x + dx, y: area.center.y + dy }
      : null;
    await updateArea(sessionId, area.id, {
      cells: nextCells,
      center,
      anchoredTo: null,
    });
  };

  const handleRemoveArea = async (areaId) => {
    await deleteArea(sessionId, areaId).catch(console.error);
  };

  const openGmSettings = () => {
    setEditMapW(String(session?.mapWidth ?? 20));
    setEditMapH(String(session?.mapHeight ?? 15));
    setEditBgUrl(session?.backgroundImageUrl ?? "");
    setShowGmSettings(true);
  };

  const handleSaveGmSettings = async (e) => {
    e.preventDefault();
    if (!sessionId || !session || !isGM) return;
    const w = Math.max(5, Math.min(50, Number(editMapW) || 20));
    const h = Math.max(5, Math.min(50, Number(editMapH) || 15));
    const url = editBgUrl.trim();
    let patch;
    try {
      // Imagem enviada vai para a biblioteca: repetida na sessão e na cena, passaria do limite do banco.
      const uploaded = url.startsWith("data:")
        ? await addGmLibraryItem(username, "images", { name: `Mapa: ${session.mapSequence?.[currentMapIndex]?.name || session.name}`, url })
        : "";
      const map = {
        mapWidth: w,
        mapHeight: h,
        backgroundImageUrl: uploaded ? "" : url,
        backgroundImageId: uploaded || (url ? "" : session.backgroundImageId || ""),
      };
      patch = { ...map, mapSequence: (session.mapSequence || []).map((m, i) => (i === currentMapIndex ? { ...m, ...map } : m)) };
      await updateSession(sessionId, patch);
    } catch (err) {
      notifyError("Não foi possível salvar o mapa: " + err.message);
      return;
    }
    setSession((s) => (s ? { ...s, ...patch } : s));
    setShowGmSettings(false);
  };

  const saveScenes = async () => {
    const scenes = sceneDraft.map(normalizeScene);
    const { mapWidth, mapHeight, backgroundImageUrl, backgroundImageId } = scenes[currentMapIndex] || scenes[0];
    try {
      await updateSession(sessionId, { mapSequence: scenes, mapWidth, mapHeight, backgroundImageUrl, backgroundImageId });
      setSceneDraft(null);
      toast("Cenas salvas.", "success");
    } catch (err) {
      notifyError("Não foi possível salvar as cenas: " + err.message);
    }
  };

  const canMoveToken = (token) => {
    if (!username) return false;
    return isGM || token.ownerUsername === username;
  };

  const canEditTokenColor = (token) => {
    if (!username) return false;
    return isGM || token.ownerUsername === username;
  };

  const handleTokenPointerDown = (e, token) => {
    if (toolActive || e.button > 0) return;
    e.stopPropagation();
    if (!canMoveToken(token)) return;
    e.preventDefault();
    activePointerIdRef.current = e.pointerId;
    dragMetaRef.current = { startX: e.clientX, startY: e.clientY, moved: false };
    const x = Math.max(0, Math.min((session?.mapWidth ?? 20) - 1, Number(token.x) || 0));
    const y = Math.max(0, Math.min((session?.mapHeight ?? 15) - 1, Number(token.y) || 0));
    dragEndPosRef.current = { x, y };
    setDragging({
      tokenId: token.id,
      startX: e.clientX,
      startY: e.clientY,
      gridX: x,
      gridY: y,
      moved: false,
    });
  };

  useEffect(() => {
    if (!dragging.tokenId || !session || !mapRef.current) return;
    const tokenIdToUpdate = dragging.tokenId;
    const mapW = session.mapWidth || 20;
    const mapH = session.mapHeight || 15;

    const onMove = (e) => {
      if (activePointerIdRef.current != null && e.pointerId != null && e.pointerId !== activePointerIdRef.current) return;
      const el = mapRef.current;
      if (!el) return;
      const dx = Math.abs(e.clientX - dragging.startX);
      const dy = Math.abs(e.clientY - dragging.startY);
      const moved = dx > 3 || dy > 3;
      if (moved) dragMetaRef.current.moved = true;
      const rect = el.getBoundingClientRect();
      const cellX = Math.floor(((e.clientX - rect.left) / rect.width) * mapW);
      const cellY = Math.floor(((e.clientY - rect.top) / rect.height) * mapH);
      const x = Math.max(0, Math.min(mapW - 1, cellX));
      const y = Math.max(0, Math.min(mapH - 1, cellY));
      dragEndPosRef.current = { x, y };
      setDragging((d) => ({ ...d, gridX: x, gridY: y, moved: d.moved || moved }));
    };

    const onUp = (e) => {
      if (activePointerIdRef.current != null && e?.pointerId != null && e.pointerId !== activePointerIdRef.current) return;
      const currentToken = tokens.find((t) => t.id === tokenIdToUpdate);
      const { x, y } = dragEndPosRef.current;
      const changedCell = currentToken && (currentToken.x !== x || currentToken.y !== y);
      if (dragMetaRef.current.moved && changedCell) {
        // Mostra já no lugar novo; o banco confirma em seguida.
        setTokens((list) => list.map((t) => (t.id === tokenIdToUpdate ? { ...t, x, y } : t)));
        moveToken(currentToken, x, y);
      } else if (currentToken && !dragMetaRef.current.moved) {
        openTokenMenu(currentToken, e.clientX, e.clientY);
      }
      setDragging({ tokenId: null, startX: 0, startY: 0, gridX: 0, gridY: 0 });
      activePointerIdRef.current = null;
      dragMetaRef.current = { startX: 0, startY: 0, moved: false };
    };

    window.addEventListener("pointermove", onMove, { passive: false });
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- as demais funções só leem estes valores
  }, [dragging.tokenId, sessionId, session, tokens, allAreas]);

  const handleBack = () => {
    if (embedded && onBack) onBack();
    else navigate("/", { replace: true });
  };

  const handleEndSession = async () => {
    const kept = !!(session.campaignId || session.recordingPending);
    const ok = await confirmDialog("Terminar esta sessão?", {
      message: kept
        ? "Ela vai para a gaveta com mapas e tokens, e o diário da campanha ganha o resumo. Os jogadores saem da mesa."
        : "O mapa, os tokens e as rolagens serão apagados para todos. As fichas continuam salvas. Para guardar, use Engavetar.",
      confirmLabel: "Terminar sessão",
      danger: !kept,
    });
    if (!ok) return;
    // Com prêmios, a sessão só fecha quando o mestre sair da tela deles (ver SessionAwards).
    const awarded = await showAwards(session).catch((err) => console.error("Prêmios não calculados:", err));
    if (awarded) return;
    try {
      await closeSession(session);
      toast(kept ? "Sessão guardada na gaveta." : "Sessão encerrada.", "success");
      handleBack();
    } catch (err) {
      console.error(err);
      notifyError("Erro ao terminar sessão: " + err.message);
    }
  };

  const handleShelve = async () => {
    const ok = await confirmDialog("Engavetar esta sessão?", {
      message: "Ela fica guardada como está e só você entra nela. Dá para abrir de novo em Campanhas.",
      confirmLabel: "Engavetar",
    });
    if (ok) shelveSession(session).catch((err) => notifyError("Não foi possível engavetar: " + err.message));
  };

  if (error) {
    return (
      <div className={`map-view map-view--error ${embedded ? "map-view--embedded" : ""}`}>
        <p>{error}</p>
        <button type="button" className="btn-primary" onClick={handleBack}>
          Voltar
        </button>
      </div>
    );
  }

  if (!session) {
    return (
      <div className={`map-view map-view--loading ${embedded ? "map-view--embedded" : ""}`}>
        <p>Carregando sessão...</p>
      </div>
    );
  }

  if (session.shelved && !isGM) {
    return (
      <div className={`map-view map-view--error ${embedded ? "map-view--embedded" : ""}`}>
        <p>O mestre guardou esta sessão. Ela volta quando ele abrir de novo.</p>
        <button type="button" className="btn-primary" onClick={handleBack}>
          Voltar
        </button>
      </div>
    );
  }

  const gridW = session.mapWidth || 20;
  const gridH = session.mapHeight || 15;
  const cellSize = CELL;
  const bgUrl = libraryBackground || session.backgroundImageUrl || "";
  const wallCells = areas.filter((a) => a.kind === "wall").flatMap((a) => a.cells || []);
  const myViewerToken = myTokens[0] || visibleTokens.find((t) => t.ownerUsername === username);
  // Sem token no mapa, o jogador vê tudo o que o mestre não cobriu.
  const visibleCellSet = computeVisibleCells({
    viewerToken: myViewerToken,
    gridW,
    gridH,
    wallCells: myViewerToken ? wallCells : [],
    fogCells: session.fogCells || [],
    isGM,
  });

  const fogCells = fogDraft
    ? fogDraft.add
      ? [...(session.fogCells || []), ...fogDraft.cells.values()]
      : (session.fogCells || []).filter((c) => !fogDraft.cells.has(cellKey(c)))
    : session.fogCells || [];
  const hiddenCells = isGM
    ? fogCells
    : Array.from({ length: gridW * gridH }, (_, i) => ({ x: i % gridW, y: Math.floor(i / gridW) })).filter(
        (c) => !visibleCellSet.has(cellKey(c))
      );

  const renderTokens = () =>
    visibleTokens.map((token) => {
      const isDraggingThis = dragging.tokenId === token.id;
      const x = isDraggingThis ? dragging.gridX : token.x;
      const y = isDraggingThis ? dragging.gridY : token.y;
      if (!isGM && token.ownerUsername !== username && !visibleCellSet.has(`${Math.round(x)},${Math.round(y)}`)) return null;
      const active = currentTurnPlayer
        ? currentTurnPlayer.tokenId
          ? currentTurnPlayer.tokenId === token.id
          : currentTurnPlayer.ownerUsername === token.ownerUsername && currentTurnPlayer.characterId === token.characterId
        : false;
      return (
        <MapToken
          key={token.id}
          token={token}
          player={token.ownerUsername !== session.gmUsername ? token.ownerUsername : undefined}
          x={x}
          y={y}
          cell={cellSize}
          draggable={canMoveToken(token)}
          dragging={isDraggingThis}
          active={active}
          health={tokenHealth(token)}
          effects={tokenEffects(token)}
          onPointerDown={(e) => handleTokenPointerDown(e, token)}
          onMenu={(mx, my) => openTokenMenu(token, mx, my)}
          onStep={(dx, dy) =>
            moveToken(token, Math.max(0, Math.min(gridW - 1, token.x + dx)), Math.max(0, Math.min(gridH - 1, token.y + dy)))
          }
        />
      );
    });

  const roundTracker = normalizeRoundTracker(session.roundTracker);
  const currentTurnPlayer = getCurrentParticipant(roundTracker);
  const players = sessionPlayers(session, tokens);
  const openObject = objects.find((o) => o.id === openObjectId && canSeeObject(o, username, isGM));

  const renderObjects = () =>
    objects
      .filter((o) => (Number(o.mapIndex) || 0) === currentMapIndex && canSeeObject(o, username, isGM) && (isGM || visibleCellSet.has(cellKey(o))))
      .map((o) => (
        <button
          key={o.id}
          type="button"
          className={`map-object ${o.hidden && isGM ? "map-object--hidden" : ""} ${o.opened ? "map-object--open" : ""} ${
            o.opened && !o.items?.length ? "map-object--empty" : ""
          }`}
          style={{ transform: `translate(${o.x * cellSize}px, ${o.y * cellSize}px)` }}
          title={o.name}
          aria-label={`${o.name}, coluna ${o.x + 1}, linha ${o.y + 1}`}
          onPointerDown={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
          onClick={() => onOpenObject(o.id)}
        >
          {o.icon}
        </button>
      ));
  const menuToken = tokens.find((t) => t.id === tokenMenu.tokenId);
  const isMyTurn =
    !isGM &&
    currentTurnPlayer?.ownerUsername &&
    currentTurnPlayer.ownerUsername === username;

  return (
    <div className={`map-view ${embedded ? "map-view--embedded" : ""}`}>
      {(showJoinOverlay || showAddOwnToken) && !isGM && (
        <div
          className="map-join-overlay"
          onClick={() => {
            setShowJoinOverlay(false);
            setShowAddOwnToken(false);
          }}
        >
          <div className="map-join-modal" onClick={(e) => e.stopPropagation()}>
            <h3>{showAddOwnToken ? "Adicionar token (invocação)" : "Adicionar seu personagem"}</h3>
            {myCharacters.length === 0 ? (
              <>
                <p className="muted">Você não tem fichas do sistema desta sessão. Crie uma antes de entrar.</p>
                <button type="button" className="btn-primary fullwidth" onClick={handleBack}>
                  Voltar às fichas
                </button>
              </>
            ) : (
              <>
            <div className="form-group">
              <label>Cor do token</label>
              <input type="color" value={joinColor} onChange={(e) => setJoinColor(e.target.value)} className="input-color" />
            </div>
            <p className="muted">Escolha a ficha para criar um token nesta sessão:</p>
            <ul className="join-char-list">
              {myCharacters.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    className="btn-primary fullwidth"
                    onClick={() => handlePickCharacterInMap(c)}
                  >
                    {c.name || "Sem nome"}
                  </button>
                </li>
              ))}
            </ul>
            {showAddOwnToken && (
              <button
                type="button"
                className="btn-secondary fullwidth"
                style={{ marginTop: 8 }}
                onClick={() => setShowAddOwnToken(false)}
              >
                Fechar
              </button>
            )}
              </>
            )}
          </div>
        </div>
      )}
      {isGM && showGmAddToken && (
        <AddTokenDialog
          sessionId={sessionId}
          username={username}
          session={session}
          scene={session.mapSequence?.[currentMapIndex]}
          creatures={creatures}
          tokens={visibleTokens}
          onClose={() => setShowGmAddToken(false)}
        />
      )}
      {isGM && sceneDraft && (
        <div className="modal-overlay" onClick={() => setSceneDraft(null)}>
          <div className="modal-content scene-modal" role="dialog" aria-label="Editar cenas" onClick={(e) => e.stopPropagation()}>
            <h3>Cenas da sessão</h3>
            <SceneEditor
              scenes={sceneDraft}
              onChange={setSceneDraft}
              images={library.images}
              sounds={library.sounds}
              creatures={creatures}
              fixedCount={session.mapSequence?.length || 1}
            />
            <div className="session-wizard-footer">
              <button type="button" className="btn-outline" onClick={() => setSceneDraft(null)}>
                Cancelar
              </button>
              <button type="button" className="btn-primary" onClick={saveScenes}>
                Salvar cenas
              </button>
            </div>
          </div>
        </div>
      )}
      {showAreaNameModal && (
        <div
          className="map-join-overlay"
          onClick={() => {
            setShowAreaNameModal(false);
            setAreaDraft([]);
            setAreaName("");
            setAreaExcludeTokenIds([]);
            coneDraftRef.current = null;
          }}
        >
          <div className="map-join-modal" onClick={(e) => e.stopPropagation()}>
            <h3>Nome da área de efeito</h3>
            <form onSubmit={saveArea}>
              <div className="form-group">
                <label>Nome</label>
                <input type="text" className="input-login" value={areaName} onChange={(e) => setAreaName(e.target.value)} placeholder="Ex: Explosão, Névoa" />
              </div>
              {areaTool === "cone" && (
                <div className="form-group">
                  <label>Ângulo do cone (graus)</label>
                  <input type="number" className="input-login" min={30} max={150} value={coneAngleDeg} onChange={(e) => { const v = Number(e.target.value) || 90; setConeAngleDeg(v); recomputeConeDraft(v); }} />
                </div>
              )}
              <div className="form-group">
                <label>Cor</label>
                <input type="color" value={areaColor} onChange={(e) => setAreaColor(e.target.value)} className="input-color" />
              </div>
              <div className="form-group">
                <label>Efeito da zona</label>
                <select className="input-login" value={areaZoneMode} onChange={(e) => setAreaZoneMode(e.target.value)}>
                  <option value="none">Nenhum</option>
                  <option value="continuous">Contínuo (some ao sair)</option>
                  <option value="status">Status (tick turno/rodada)</option>
                </select>
              </div>
              {areaZoneMode !== "none" && (
                <>
                  <div className="form-group">
                    <label>Dano / valor</label>
                    <input type="number" className="input-login" value={areaZoneDamage} onChange={(e) => setAreaZoneDamage(e.target.value)} />
                  </div>
                  {areaZoneMode === "status" && (
                    <>
                      <div className="form-group">
                        <label>Nome do status</label>
                        <input className="input-login" value={areaZoneName} onChange={(e) => setAreaZoneName(e.target.value)} placeholder="Envenenado..." />
                      </div>
                      <div className="form-group">
                        <label>Tick</label>
                        <select className="input-login" value={areaZoneTick} onChange={(e) => setAreaZoneTick(e.target.value)}>
                          <option value="turnEnd">Fim do turno</option>
                          <option value="turnStart">Início do turno</option>
                          <option value="round">Fim da rodada</option>
                        </select>
                      </div>
                    </>
                  )}
                  <div className="form-group">
                    <label>Exceções (não aplicar a)</label>
                    <div className="map-area-exclude-list">
                      {visibleTokens.length === 0 && (
                        <span className="muted small">Nenhum token no mapa.</span>
                      )}
                      {visibleTokens.map((t) => {
                        const checked = areaExcludeTokenIds.includes(t.id);
                        return (
                          <label key={t.id} className="map-area-exclude-item">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => {
                                setAreaExcludeTokenIds((prev) =>
                                  checked ? prev.filter((id) => id !== t.id) : [...prev, t.id]
                                );
                              }}
                            />
                            <span>{t.characterName || t.id}</span>
                          </label>
                        );
                      })}
                    </div>
                    <p className="muted small" style={{ marginTop: 6 }}>
                      Marcados ficam de fora do efeito. Demais na área recebem ao salvar.
                    </p>
                  </div>
                </>
              )}
              <button type="submit" className="btn-primary fullwidth">Salvar área</button>
              <button type="button" className="btn-secondary fullwidth" style={{ marginTop: 8 }} onClick={() => { setShowAreaNameModal(false); setAreaDraft([]); setAreaName(""); setAreaExcludeTokenIds([]); coneDraftRef.current = null; }}>Cancelar</button>
            </form>
          </div>
        </div>
      )}
      {isGM && showGmSettings && (
        <div className="map-join-overlay" onClick={() => setShowGmSettings(false)}>
          <div className="map-join-modal" onClick={(e) => e.stopPropagation()}>
            <h3>Configurar mapa</h3>
            <p className="muted">Cada quadrado = 1 metro. Largura e altura em quadrados.</p>
            <form onSubmit={handleSaveGmSettings}>
              <div className="form-group">
                <label>Largura (quadrados)</label>
                <input type="number" className="input-login" min={5} max={50} value={editMapW} onChange={(e) => setEditMapW(e.target.value)} />
              </div>
              <div className="form-group">
                <label>Altura (quadrados)</label>
                <input type="number" className="input-login" min={5} max={50} value={editMapH} onChange={(e) => setEditMapH(e.target.value)} />
              </div>
              <div className="form-group">
                <label>URL da imagem de fundo</label>
                <input type="text" className="input-login" value={editBgUrl} onChange={(e) => setEditBgUrl(e.target.value)} placeholder="https://... ou use o upload abaixo" />
              </div>
              <div className="form-group">
                <label>Ou envie uma imagem</label>
                <input
                  type="file"
                  accept="image/*"
                  className="input-login"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    if (file.size > 800000) {
                      notifyError("Imagem muito grande (máx. ~800 KB). Use uma URL ou redimensione.");
                      return;
                    }
                    const reader = new FileReader();
                    reader.onload = () => setEditBgUrl(reader.result || "");
                    reader.readAsDataURL(file);
                    e.target.value = "";
                  }}
                />
              </div>
              <button type="submit" className="btn-primary fullwidth">Salvar</button>
              <button type="button" className="btn-secondary fullwidth" style={{ marginTop: 8 }} onClick={() => setShowGmSettings(false)}>Cancelar</button>
            </form>
          </div>
        </div>
      )}
      {menuToken && (
        <TokenMenu
          key={menuToken.id}
          sessionId={sessionId}
          token={menuToken}
          at={tokenMenu}
          isGM={isGM}
          health={tokenHealth(menuToken)}
          effects={tokenEffects(menuToken)}
          onClose={closeTokenMenu}
          onDuplicate={() => duplicateToken(menuToken)}
          onRemove={() => handleRemoveToken(menuToken.id)}
          onOpenSheet={
            menuToken.ownerUsername === username && (menuToken.sheetId || !isNpcToken(menuToken)) && onOpenSheet
              ? () => onOpenSheet(menuToken.sheetId || menuToken.characterId)
              : undefined
          }
          onWhisper={
            menuToken.ownerUsername !== username
              ? () => {
                  closeTokenMenu();
                  onWhisper(menuToken.ownerUsername);
                }
              : undefined
          }
          onPresent={
            isGM
              ? () => {
                  closeTokenMenu();
                  presentToken(session, menuToken);
                }
              : undefined
          }
          onAskTest={
            isGM && menuToken.ownerUsername !== username
              ? () => {
                  setAskingTest([menuToken.ownerUsername]);
                  closeTokenMenu();
                }
              : undefined
          }
        />
      )}
      {openObject && (
        <ObjectDialog
          key={openObject.id}
          sessionId={sessionId}
          session={session}
          object={openObject}
          isGM={isGM}
          players={players}
          taker={taker}
          onClose={() => onOpenObject("")}
          onEdit={() => {
            setObjectDraft(openObject);
            onOpenObject("");
          }}
          onMove={() => {
            setMovingObject(openObject.id);
            onOpenObject("");
          }}
          onAskTest={() => {
            setRevealing(openObject);
            onOpenObject("");
          }}
        />
      )}
      {objectDraft && <ObjectEditor sessionId={sessionId} username={username} draft={objectDraft} onClose={() => setObjectDraft(null)} />}
      {revealing && (
        <AskTestDialog
          sessionId={sessionId}
          username={username}
          players={players.filter((p) => !(revealing.visibleTo || []).includes(p.username))}
          reveal={revealing}
          onClose={() => setRevealing(null)}
        />
      )}
      {askingTest && (
        <AskTestDialog
          sessionId={sessionId}
          username={username}
          players={players}
          preselected={askingTest}
          onClose={() => setAskingTest(null)}
        />
      )}
      {showNotesOverlay && (
        <div className="map-join-overlay" onClick={() => setShowNotesOverlay(false)}>
          <div
            className="map-notes-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <NotesPanel embedded onClose={() => setShowNotesOverlay(false)} />
          </div>
        </div>
      )}
      {session.shelved && (
        <div className="map-shelved">
          <span>Na gaveta: só você vê esta sessão. Prepare cenas, tokens e névoa com calma.</span>
          <button type="button" className="btn-primary small" onClick={() => openShelvedSession(sessionId).catch((err) => notifyError(err.message))}>
            Abrir para os jogadores
          </button>
        </div>
      )}
      <div className="map-view-header">
        <h2>{session.name || "Mapa"}</h2>
        <span className="map-view-role">{isGM ? "Mestre" : "Jogador"}</span>
        <div
          className={`map-turn-banner ${isMyTurn ? "map-turn-banner--yours" : ""}`}
          title="Rodada e turno atuais (visível para todos)"
        >
          <span className="map-turn-banner-round">
            Rodada {roundTracker.currentRound}
          </span>
          <span className="map-turn-banner-sep">·</span>
          <span className="map-turn-banner-turn">
            {currentTurnPlayer
              ? `Turno: ${currentTurnPlayer.label}`
              : "fora de combate"}
          </span>
          {roundTracker.turnOrder?.length > 0 && (
            <span className="map-turn-banner-idx muted small">
              ({roundTracker.currentTurnIndex + 1}/{roundTracker.turnOrder.length})
            </span>
          )}
          {isMyTurn && <span className="map-turn-banner-you">Sua vez</span>}
        </div>
        <SessionGmPanel
          session={session}
          sessionId={sessionId}
          username={username}
          isGM={isGM}
          tokens={visibleTokens}
          creatures={creatures}
          onSessionUpdate={setSession}
          onEditScenes={() => setSceneDraft((session.mapSequence?.length ? session.mapSequence : [session]).map(normalizeScene))}
        />
        {isGM ? (
          <button type="button" className="btn-outline" onClick={() => setAskingTest([])}>
            Pedir teste
          </button>
        ) : (
          <button type="button" className="btn-outline" onClick={() => requestPause(sessionId)} title="Avisa só o mestre, sem o seu nome">
            Pedir pausa
          </button>
        )}
        <button type="button" className="btn-outline" onClick={copyInvite} title={`Código: ${sessionId}`}>
          Copiar convite
        </button>
        <button type="button" className={`map-ruler-btn ${rulerMode ? "map-ruler-btn--active" : ""}`} onClick={() => { setRulerMode((m) => !m); setRulerPoints([]); }} title="Régua: clique duas células para medir">
          Régua
        </button>
        <button
          type="button"
          className="btn-outline"
          onClick={() => setShowNotesOverlay(true)}
          title="Suas Notas de Perfil — visíveis só para você, mestre ou jogador"
        >
          Notas
        </button>
        {!isGM && (
          <button
            type="button"
            className="btn-primary"
            onClick={async () => {
              await ensureMyCharactersLoaded();
              setShowAddOwnToken(true);
            }}
            title="Adicionar outro token seu (invocação, aliado, etc.)"
          >
            + Meu token
          </button>
        )}
        {canMakuCircle && (
          <>
            <button
              type="button"
              className={`btn-primary ${makuCircleMode ? "map-ruler-btn--active" : ""}`}
              onClick={() => {
                setMakuCircleMode((v) => !v);
                setAreaTool(null);
                setRulerMode(false);
              }}
              title="Invocar Círculo do Caos no mapa (escolha o raio e clique)"
            >
              {makuCircleMode ? "Clique no mapa…" : "Invocar círculo"}
            </button>
            <input
              type="number"
              className="input-login"
              style={{ width: 64 }}
              min={1}
              max={30}
              value={makuCircleRadius}
              onChange={(e) => setMakuCircleRadius(e.target.value)}
              title="Raio do círculo (metros/células)"
            />
            {myTokens[0] && (
              <button
                type="button"
                className="btn-outline"
                title="Centrar no seu token"
                onClick={() => {
                  const t = myTokens[0];
                  const fp = tokenFootprint(t);
                  placeMakuCircle({ x: Math.round(fp.cx), y: Math.round(fp.cy) });
                }}
              >
                No meu token
              </button>
            )}
          </>
        )}
        {isGM && (
          <>
            <button type="button" className="btn-primary" onClick={() => setShowGmAddToken(true)}>
              Adicionar token
            </button>
            <button type="button" className="btn-outline" onClick={openGmSettings}>
              Configurar mapa
            </button>
            {!areaTool ? (
              <select className="input-login" style={{ width: "auto" }} value="" onChange={(e) => { const v = e.target.value; if (v) { setAreaTool(v); setAreaDraft([]); setAreaDraftCenter(null); setAreaKind(v === "wall" || v === "table" ? v : "area"); } }}>
                <option value="">Área / objeto...</option>
                <option value="circle">Círculo (diâmetro)</option>
                <option value="circleRadius">Círculo (centro em token + raio)</option>
                <option value="cone">Cone</option>
                <option value="freeform">Desenho livre</option>
                <option value="wall">Parede (obscura visão)</option>
                <option value="table">Mesa / obstáculo</option>
                <option value="object">Objeto que dá para pegar</option>
                <option value="chest">Baú de recompensas</option>
              </select>
            ) : (
              <>
                <span className="muted">
                  {areaTool === "circle" && "Círculo: 2 pontos (polo fora da grid é ajustado)"}
                  {areaTool === "circleRadius" && "Clique no mapa (ou use token) + raio"}
                  {areaTool === "cone" && "Cone: origem + direção"}
                  {areaTool === "freeform" && "Livre: clique nas células"}
                  {(areaTool === "wall" || areaTool === "table") && "Clique células; depois Concluir"}
                  {(areaTool === "object" || areaTool === "chest") && "Clique onde ele fica"}
                </span>
                {areaTool === "circleRadius" && (
                  <>
                    <select className="input-login" style={{ width: "auto" }} value={areaAnchorTokenId} onChange={(e) => setAreaAnchorTokenId(e.target.value)}>
                      <option value="">Centro: célula clicada</option>
                      {visibleTokens.map((t) => (
                        <option key={t.id} value={t.id}>{t.characterName}</option>
                      ))}
                    </select>
                    <input type="number" className="input-login" style={{ width: 64 }} min={1} value={areaRadius} onChange={(e) => setAreaRadius(e.target.value)} title="Raio" />
                  </>
                )}
                {(areaTool === "freeform" || areaTool === "wall" || areaTool === "table") && (
                  <button type="button" className="btn-primary" onClick={finishFreeformArea}>Concluir desenho</button>
                )}
                <button type="button" className="btn-secondary" onClick={() => { setAreaTool(null); setAreaDraft([]); setAreaDraftCenter(null); setShowAreaNameModal(false); }}>Cancelar</button>
              </>
            )}
            <button type="button" className={fogMode ? "btn-primary" : "btn-outline"} onClick={() => setFogMode((v) => !v)}>
              {fogMode ? "Concluir névoa" : "Névoa"}
            </button>
            {movingObject && (
              <>
                <span className="muted">Clique no novo lugar do objeto.</span>
                <button type="button" className="btn-secondary" onClick={() => setMovingObject("")}>
                  Cancelar
                </button>
              </>
            )}
            {fogMode && (
              <>
                <span className="muted">Arraste para cobrir; comece numa célula coberta para revelar.</span>
                <button type="button" className="btn-outline" onClick={() => coverAll(true)}>Cobrir tudo</button>
                <button type="button" className="btn-outline" onClick={() => coverAll(false)}>Revelar tudo</button>
              </>
            )}
          </>
        )}
        {(isGM || canMakuCircle) && areas.length > 0 && (
          <div className="map-areas-list">
            {areas
              .filter((a) => isGM || a.name === MAKU_CIRCLE_NAME)
              .map((a) => (
              <span key={a.id} className="map-area-chip">
                {a.name}{a.kind && a.kind !== "area" ? ` [${a.kind}]` : ""}
                {a.zoneEffect?.excludeTokenIds?.length > 0 && (
                  <span className="muted small" title="Com exceções">*</span>
                )}
                {isGM && (
                  <>
                    <button type="button" className="btn-outline small" onClick={() => nudgeArea(a, -1, 0)} title="←">←</button>
                    <button type="button" className="btn-outline small" onClick={() => nudgeArea(a, 1, 0)} title="→">→</button>
                    <button type="button" className="btn-outline small" onClick={() => nudgeArea(a, 0, -1)} title="↑">↑</button>
                    <button type="button" className="btn-outline small" onClick={() => nudgeArea(a, 0, 1)} title="↓">↓</button>
                  </>
                )}
                <button type="button" className="btn-danger small" onClick={() => handleRemoveArea(a.id)} title="Remover">×</button>
              </span>
            ))}
          </div>
        )}
        {!embedded && (
          <button type="button" className="btn-outline" onClick={handleBack}>
            Sair da sessão
          </button>
        )}
        {isGM && !session.shelved && (
          <>
            <button type="button" className="btn-outline" onClick={handleShelve}>
              Engavetar
            </button>
            <button type="button" className="btn-outline" onClick={handleEndSession}>
              Terminar sessão
            </button>
          </>
        )}
      </div>
      <div className={`map-stage ${toolActive ? "map-stage--tool" : ""}`} ref={viewport.setContainer} {...viewport.handlers}>
        <div
          ref={mapRef}
          className={`map-board ${viewport.animated ? "map-board--animated" : ""}`}
          onClick={handleMapClick}
          onDoubleClick={handlePing}
          onPointerDown={(e) => {
            if (!fogMode || !isGM || e.button > 0) return;
            paintFog(e, true);
          }}
          onPointerMove={(e) => fogDraft && paintFog(e, false)}
          onPointerUp={commitFog}
          onPointerLeave={commitFog}
          style={{
            width: gridW * cellSize,
            height: gridH * cellSize,
            transform: `translate(${viewport.view.x}px, ${viewport.view.y}px) scale(${viewport.view.k})`,
            backgroundImage: bgUrl ? `url(${JSON.stringify(bgUrl)})` : undefined,
          }}
        >
          <div className="map-grid" style={{ backgroundSize: `${cellSize}px ${cellSize}px` }} />
          <svg className="map-layer" viewBox={`0 0 ${gridW} ${gridH}`} aria-hidden="true">
            {areas.map((area) => (
              <path
                key={area.id}
                className={area.kind === "wall" ? "map-wall" : "map-area"}
                d={cellsPath(area.cells)}
                fill={area.kind === "wall" ? undefined : String(area.color).slice(0, 7)}
              >
                <title>{area.name}</title>
              </path>
            ))}
            <path className="map-area map-area--draft" d={cellsPath(areaDraftCenter ? [areaDraftCenter, ...areaDraft] : areaDraft)} fill={areaColor} />
            <path className={`map-fog ${isGM ? "map-fog--gm" : ""}`} d={cellsPath(hiddenCells)} />
            {rulerPoints.length > 0 && <circle className="map-ruler-dot" cx={rulerPoints[0].x + 0.5} cy={rulerPoints[0].y + 0.5} r={0.18} />}
            {rulerPoints.length === 2 && (
              <line
                className="map-ruler-line"
                x1={rulerPoints[0].x + 0.5}
                y1={rulerPoints[0].y + 0.5}
                x2={rulerPoints[1].x + 0.5}
                y2={rulerPoints[1].y + 0.5}
              />
            )}
          </svg>
          <div className="map-tokens-layer">
            {renderObjects()}
            {renderTokens()}
          </div>
          {ping && (ping.mapIndex || 0) === currentMapIndex && (
            <div key={ping.at} className="map-ping" style={{ left: (ping.x + 0.5) * cellSize, top: (ping.y + 0.5) * cellSize }}>
              <i />
              <i />
              <span>{ping.by}</span>
            </div>
          )}
        </div>
        <TensionClocks session={session} isGM={isGM} />
        <ReactionBar sessionId={sessionId} username={username} name={isGM ? "Mestre" : taker?.name || username} />
        <div className="map-zoom" onPointerDown={(e) => e.stopPropagation()}>
          <button type="button" onClick={viewport.zoomIn} aria-label="Aproximar">+</button>
          <button type="button" onClick={viewport.zoomOut} aria-label="Afastar">−</button>
          <button type="button" onClick={viewport.fit} aria-label="Enquadrar o mapa" title="Enquadrar o mapa">⤢</button>
        </div>
        {rulerPoints.length === 2 && (
          <div className="map-ruler-label">
            {Math.abs(rulerPoints[1].x - rulerPoints[0].x) + Math.abs(rulerPoints[1].y - rulerPoints[0].y)} m
          </div>
        )}
      </div>
      <p className="map-help muted">Dois cliques no mapa chamam a atenção de todos para o ponto. Clique num token para abrir as opções.</p>
    </div>
  );
}
