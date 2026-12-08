import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useUser } from "../context/UserContext";
import SessionCards from "../components/SessionCards";
import { createCampaign, listCampaigns } from "../services/campaignService";
import { listGmSessions } from "../services/sessionService";
import { isMestreAccount } from "../utils/mestreAccount";
import { notifyError } from "../ui/feedback";
import "./JoinPage.css";

export default function CampaignsPage({ onNewSession }) {
  const navigate = useNavigate();
  const { username } = useUser();
  const canGm = isMestreAccount(username);
  const [campaigns, setCampaigns] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [name, setName] = useState("");

  const refresh = useCallback(() => {
    Promise.all([listCampaigns(username), canGm ? listGmSessions(username) : []])
      .then(([all, mine]) => {
        setCampaigns(all);
        setSessions(mine);
      })
      .catch((err) => {
        setCampaigns((list) => list || []);
        notifyError("Não foi possível carregar as campanhas: " + err.message);
      });
  }, [username, canGm]);
  useEffect(refresh, [refresh]);

  const create = async (e) => {
    e.preventDefault();
    try {
      navigate(`/campanhas/${await createCampaign(username, name)}`);
    } catch (err) {
      notifyError("Não foi possível criar a campanha: " + err.message);
    }
  };

  const loose = sessions.filter((s) => !s.campaignId || !campaigns?.some((c) => c.id === s.campaignId));
  return (
    <main className="page view-enter">
      <div className="page-head">
        <button type="button" className="btn-outline" onClick={() => navigate("/")}>
          ← Voltar
        </button>
        <h1>Campanhas</h1>
      </div>
      {canGm && (
        <form className="page-form" onSubmit={create}>
          <input className="input-login" required maxLength={80} placeholder="Nome da nova campanha" aria-label="Nome da nova campanha" value={name} onChange={(e) => setName(e.target.value)} />
          <button type="submit" className="btn-primary">
            Criar campanha
          </button>
        </form>
      )}
      {campaigns === null && (
        <div className="skeleton-list" role="status" aria-label="Carregando campanhas">
          <i />
          <i />
        </div>
      )}
      {campaigns?.length === 0 && (
        <p className="muted">
          {canGm
            ? "Uma campanha reúne as sessões, o diário, as tramas e as imagens já mostradas."
            : "Quando você jogar uma sessão de campanha, ela aparece aqui com o diário e as imagens já mostradas."}
        </p>
      )}
      <ul className="card-list">
        {(campaigns || []).map((c) => (
          <li key={c.id}>
            <button type="button" className="session-row" onClick={() => navigate(`/campanhas/${c.id}`)}>
              <span>
                <strong>{c.name}</strong>
                <small>
                  {c.gmUsername === username ? `${sessions.filter((s) => s.campaignId === c.id).length} sessões` : `Mestre: ${c.gmUsername}`}
                </small>
              </span>
              <b>Abrir</b>
            </button>
          </li>
        ))}
      </ul>
      {canGm && campaigns && (
        <>
          <div className="section-head" style={{ marginTop: 28 }}>
            <h2>Sessões sem campanha</h2>
            <button type="button" className="btn-outline small" onClick={() => onNewSession("")}>
              + Nova sessão
            </button>
          </div>
          {loose.length === 0 && <p className="muted">Nenhuma.</p>}
          <SessionCards sessions={loose} campaigns={campaigns.filter((c) => c.gmUsername === username)} onChanged={refresh} />
        </>
      )}
    </main>
  );
}
