import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { collection, getDocs } from "firebase/firestore";
import { db } from "../config/firebase";
import { useUser } from "../context/UserContext";
import { switchSystem } from "../services/systemService";
import { fitsSession, sheetSystemId, system } from "../systems";
import { confirmDialog } from "../ui/feedback";
import { addToken, getSession, hasTokenInSession, listOpenSessions, onlineNames } from "../services/sessionService";
import "./JoinPage.css";

function extractSessionId(input) {
  const text = input.trim();
  return text.match(/\/session\/([a-zA-Z0-9_-]+)/)?.[1] || text;
}

function SessionRow({ session, busy, onEnter }) {
  const online = onlineNames(session);
  return (
    <li>
      <button type="button" className="session-row" disabled={busy} onClick={() => onEnter(session.id)}>
        <span>
          <strong>{session.name || "Sessão"}</strong>
          <small>Mestre: {session.gmUsername}</small>
          <small>{online.length ? `Na mesa agora: ${online.join(", ")}` : "Ninguém na mesa agora"}</small>
        </span>
        <b>Entrar</b>
      </button>
    </li>
  );
}

export default function JoinPage() {
  const navigate = useNavigate();
  const { username } = useUser();
  const [sessions, setSessions] = useState(null); // null = carregando
  const [code, setCode] = useState("");
  const [picking, setPicking] = useState(null); // sessão à espera da escolha do personagem
  const [characters, setCharacters] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const refresh = useCallback(() => {
    listOpenSessions()
      .then(setSessions)
      .catch((err) => {
        console.error(err);
        setSessions([]);
        setError("Não foi possível carregar as sessões abertas. Você ainda pode entrar pelo código.");
      });
  }, []);

  useEffect(() => {
    refresh();
    const timer = setInterval(() => document.visibilityState === "visible" && refresh(), 60000);
    return () => clearInterval(timer);
  }, [refresh]);

  const enter = async (id) => {
    setError("");
    if (!id) return setError("Digite o código ou cole o link da sessão.");
    setBusy(true);
    try {
      // Um código com caracteres inválidos faz o Firestore lançar erro.
      const session = await getSession(id).catch(() => null);
      if (!session) {
        refresh();
        return setError("Sessão não encontrada. Ela pode ter sido encerrada.");
      }
      if (session.shelved && session.gmUsername !== username) {
        return setError("O mestre ainda não abriu esta sessão para os jogadores.");
      }
      if (session.gmUsername === username || (await hasTokenInSession(id, username))) {
        return navigate(`/session/${id}`);
      }
      const snap = await getDocs(collection(db, "users", username, "characters"));
      const available = snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((c) => !c.shelved && fitsSession(c, session));
      if (!available.length) {
        if (sheetSystemId(session) === system.id) return setError("Você ainda não tem personagem. Crie uma ficha e volte aqui.");
        const ok = await confirmDialog(`Esta sessão usa ${session.systemName || "outro sistema de regras"}`, {
          message: "Você ainda não tem ficha nesse sistema. Troque para ele, crie uma ficha e volte aqui.",
          confirmLabel: "Trocar e recarregar",
        });
        if (ok) await switchSystem(sheetSystemId(session));
        return;
      }
      setCharacters(available);
      setPicking(session);
    } catch (err) {
      console.error(err);
      setError("Erro ao entrar na sessão: " + err.message);
    } finally {
      setBusy(false);
    }
  };

  const pick = async (character) => {
    setError("");
    setBusy(true);
    try {
      await addToken(picking.id, {
        ownerUsername: username,
        characterId: character.id,
        characterName: character.name || "Personagem",
        x: Math.floor(picking.mapWidth / 2),
        y: Math.floor(picking.mapHeight / 2),
        mapIndex: picking.currentMapIndex,
        image: String(character.image || "").startsWith("http") ? character.image : "",
      });
      navigate(`/session/${picking.id}`);
    } catch (err) {
      console.error(err);
      setError("Erro ao entrar na sessão: " + err.message);
      setBusy(false);
    }
  };

  return (
    <main className="join-page">
      <div className="join-panel view-enter" key={picking ? "pick" : "list"}>
        {picking ? (
          <>
            <h2>Com qual personagem?</h2>
            <p className="muted">Sessão: {picking.name || picking.id}</p>
            <ul className="join-list">
              {characters.map((c) => (
                <li key={c.id}>
                  <button type="button" className="session-row" disabled={busy} onClick={() => pick(c)}>
                    <span>
                      <strong>{c.name || "Sem nome"}</strong>
                      <small>Nível {c.level || 1}</small>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <>
            <div className="section-head">
              <h2>Sessões abertas</h2>
              <button type="button" className="link-btn" onClick={refresh}>
                Atualizar
              </button>
            </div>
            {sessions === null && (
              <div className="skeleton-list" role="status" aria-label="Carregando sessões">
                <i />
                <i />
              </div>
            )}
            {sessions?.length === 0 && <p className="muted">Nenhuma sessão aberta. Quando um mestre criar uma, ela aparece aqui.</p>}
            <ul className="join-list">
              {(sessions || []).map((s) => (
                <SessionRow key={s.id} session={s} busy={busy} onEnter={enter} />
              ))}
            </ul>
            <form
              className="join-code"
              onSubmit={(e) => {
                e.preventDefault();
                enter(extractSessionId(code));
              }}
            >
              <label htmlFor="join-code">Ou entre pelo código ou link</label>
              <div>
                <input id="join-code" className="input-new" value={code} onChange={(e) => setCode(e.target.value)} />
                <button type="submit" className="btn-outline" disabled={busy}>
                  Entrar
                </button>
              </div>
            </form>
          </>
        )}
        {error && (
          <div className="error-message" role="alert">
            {error}
          </div>
        )}
        <button type="button" className="btn-secondary fullwidth" onClick={() => (picking ? setPicking(null) : navigate("/"))}>
          {picking ? "Voltar às sessões" : "Voltar às fichas"}
        </button>
      </div>
    </main>
  );
}
