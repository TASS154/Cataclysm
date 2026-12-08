import React, { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useUser } from "../context/UserContext";
import SessionCards from "../components/SessionCards";
import { useLibraryUrl } from "../hooks/useGmLibrary";
import {
  addEntry,
  deleteCampaign,
  deleteEntry,
  subscribeCampaign,
  subscribeEntries,
  updateCampaign,
  updateEntry,
} from "../services/campaignService";
import { listGmSessions } from "../services/sessionService";
import AutoTextarea from "../ui/AutoTextarea";
import { confirmDialog, notifyError, toast } from "../ui/feedback";

const day = (ms) => new Date(ms).toLocaleDateString("pt-BR");
const failed = (err) => notifyError("Não foi possível salvar: " + err.message);

/** Campo que salva ao sair dele; mudanças de fora entram enquanto ninguém digita. */
function SavedText({ value, onSave, multiline = true, ...props }) {
  const [draft, setDraft] = useState(null);
  const Field = multiline ? AutoTextarea : "input";
  return (
    <Field
      {...props}
      value={draft ?? value ?? ""}
      onFocus={() => setDraft(value ?? "")}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        if (draft !== null && draft !== (value ?? "")) onSave(draft)?.catch(failed);
        setDraft(null);
      }}
    />
  );
}

async function remove(campaignId, entry, what) {
  const ok = await confirmDialog(`Apagar ${what}?`, { message: "Não dá para desfazer.", confirmLabel: "Apagar", danger: true });
  if (ok) deleteEntry(campaignId, entry.id).catch(failed);
}

function Journal({ campaign, entries, isGM }) {
  const shown = entries.filter((e) => e.type === "journal" && (isGM || e.shared));
  const copy = async (entry) => {
    try {
      await navigator.clipboard.writeText([entry.title, entry.auto, entry.text].filter(Boolean).join("\n\n"));
      toast("Diário copiado.", "success");
    } catch (err) {
      notifyError("Não foi possível copiar: " + err.message);
    }
  };
  return (
    <>
      {isGM && (
        <button type="button" className="btn-primary" style={{ marginBottom: 14 }} onClick={() => addEntry(campaign.id, { type: "journal", title: `Sessão de ${day(Date.now())}`, shared: false }).catch(failed)}>
          + Nova entrada
        </button>
      )}
      {shown.length === 0 && (
        <p className="muted">
          {isGM ? "Ao encerrar uma sessão desta campanha, o resumo dela aparece aqui para você completar." : "O mestre ainda não compartilhou nenhuma entrada."}
        </p>
      )}
      <ul className="card-list">
        {shown.map((e) => (
          <li key={e.id} className="card">
            <small className="muted">{day(e.at)}</small>
            {isGM ? (
              <>
                <SavedText multiline={false} className="card-title" aria-label="Título da entrada" value={e.title} onSave={(title) => updateEntry(campaign.id, e.id, { title })} />
                {e.auto && <pre>{e.auto}</pre>}
                <SavedText className="input-login" rows={4} aria-label="O que aconteceu" placeholder="O que aconteceu nesta sessão" value={e.text} onSave={(text) => updateEntry(campaign.id, e.id, { text })} />
                <div className="card-actions">
                  <label className="check-line">
                    <input type="checkbox" checked={!!e.shared} onChange={() => updateEntry(campaign.id, e.id, { shared: !e.shared }).catch(failed)} />
                    Jogadores podem ler
                  </label>
                  <button type="button" className="btn-outline" onClick={() => copy(e)}>
                    Copiar
                  </button>
                  <button type="button" className="btn-danger" onClick={() => remove(campaign.id, e, "esta entrada")}>
                    Apagar
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="card-head">
                  <strong>{e.title}</strong>
                </div>
                {e.auto && <pre>{e.auto}</pre>}
                {e.text && <pre>{e.text}</pre>}
              </>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}

function Plots({ campaign, entries }) {
  const plots = entries.filter((e) => e.type === "plot").sort((a, b) => Number(!!a.done) - Number(!!b.done));
  return (
    <>
      <button type="button" className="btn-primary" style={{ marginBottom: 14 }} onClick={() => addEntry(campaign.id, { type: "plot", title: "Nova trama", done: false }).catch(failed)}>
        + Nova trama
      </button>
      {plots.length === 0 && <p className="muted">Ganchos, segredos e planos dos vilões. Só você vê esta aba.</p>}
      <ul className="card-list">
        {plots.map((e) => (
          <li key={e.id} className={`card ${e.done ? "is-done" : ""}`}>
            <SavedText multiline={false} className="card-title" aria-label="Nome da trama" value={e.title} onSave={(title) => updateEntry(campaign.id, e.id, { title })} />
            <SavedText className="input-login" rows={4} aria-label="Detalhes da trama" placeholder="Quem está envolvido, o que os jogadores já sabem, o que vem depois" value={e.text} onSave={(text) => updateEntry(campaign.id, e.id, { text })} />
            <div className="card-actions">
              <label className="check-line">
                <input type="checkbox" checked={!!e.done} onChange={() => updateEntry(campaign.id, e.id, { done: !e.done }).catch(failed)} />
                Resolvida
              </label>
              <button type="button" className="btn-danger" onClick={() => remove(campaign.id, e, "esta trama")}>
                Apagar
              </button>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

function MuralItem({ campaign, entry, isGM, onOpen }) {
  const url = useLibraryUrl(campaign.gmUsername, "images", entry.imageId);
  return (
    <figure>
      <button type="button" className="mural-img" disabled={!url} onClick={() => onOpen(url)} aria-label={`Ver ${entry.title}`}>
        {url && <img src={url} alt="" loading="lazy" />}
      </button>
      <figcaption>
        {entry.title}
        {isGM && (
          <button type="button" className="icon-btn" aria-label={`Tirar ${entry.title} do mural`} onClick={() => deleteEntry(campaign.id, entry.id).catch(failed)}>
            ×
          </button>
        )}
      </figcaption>
    </figure>
  );
}

function Mural({ campaign, entries, isGM }) {
  const [open, setOpen] = useState("");
  const items = entries.filter((e) => e.type === "handout");
  return (
    <>
      {items.length === 0 && <p className="muted">As imagens mostradas nas sessões desta campanha ficam aqui para rever.</p>}
      <div className="mural">
        {items.map((e) => (
          <MuralItem key={e.id} campaign={campaign} entry={e} isGM={isGM} onOpen={setOpen} />
        ))}
      </div>
      {open && (
        <div className="session-handout-overlay" onClick={() => setOpen("")}>
          <img src={open} alt="" className="session-handout-img" />
          <button type="button" className="btn-outline session-handout-close">
            Fechar
          </button>
        </div>
      )}
    </>
  );
}

export default function CampaignPage({ onNewSession }) {
  const { campaignId } = useParams();
  const navigate = useNavigate();
  const { username } = useUser();
  const [campaign, setCampaign] = useState(undefined); // undefined = carregando
  const [entries, setEntries] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [tab, setTab] = useState("");
  const isGM = campaign?.gmUsername === username;

  useEffect(() => {
    const onError = (err) => {
      setCampaign((c) => c || null);
      notifyError("Não foi possível carregar a campanha: " + err.message);
    };
    const stops = [subscribeCampaign(campaignId, setCampaign, onError), subscribeEntries(campaignId, setEntries, onError)];
    return () => stops.forEach((stop) => stop());
  }, [campaignId]);

  const refresh = useCallback(() => {
    if (!isGM) return;
    listGmSessions(username)
      .then((all) => setSessions(all.filter((s) => s.campaignId === campaignId)))
      .catch((err) => notifyError("Não foi possível carregar as sessões: " + err.message));
  }, [isGM, username, campaignId]);
  useEffect(refresh, [refresh]);

  if (campaign === undefined) {
    return (
      <div className="app-loading" role="status">
        <span className="app-spinner" /> Carregando…
      </div>
    );
  }
  if (!campaign) {
    return (
      <main className="page">
        <p>Esta campanha não existe mais.</p>
        <button type="button" className="btn-primary" onClick={() => navigate("/campanhas")}>
          Ver campanhas
        </button>
      </main>
    );
  }

  const tabs = [
    isGM && { id: "sessions", label: "Sessões" },
    { id: "journal", label: "Diário" },
    isGM && { id: "plots", label: "Tramas" },
    { id: "mural", label: "Mural" },
  ].filter(Boolean);
  const current = tab || tabs[0].id;

  const removeCampaign = async () => {
    const ok = await confirmDialog(`Apagar a campanha "${campaign.name}"?`, {
      message: "O diário, as tramas e o mural serão apagados e não dá para desfazer. As sessões guardadas continuam, sem campanha.",
      confirmLabel: "Apagar campanha",
      danger: true,
    });
    if (!ok) return;
    try {
      await deleteCampaign(campaign.id);
      navigate("/campanhas");
    } catch (err) {
      notifyError("Não foi possível apagar: " + err.message);
    }
  };

  return (
    <main className="page view-enter">
      <div className="page-head">
        <button type="button" className="btn-outline" onClick={() => navigate("/campanhas")}>
          ← Campanhas
        </button>
        <h1>{campaign.name}</h1>
      </div>
      {isGM ? (
        <SavedText className="input-login" rows={2} aria-label="Sobre a campanha" placeholder="Sobre a campanha (os jogadores veem)" value={campaign.description} onSave={(description) => updateCampaign(campaign.id, { description })} />
      ) : (
        campaign.description && <p>{campaign.description}</p>
      )}
      <div className="segmented" role="tablist" style={{ marginTop: 14 }}>
        {tabs.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={current === t.id} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>
      {current === "sessions" && (
        <>
          <button type="button" className="btn-primary" style={{ marginBottom: 14 }} onClick={() => onNewSession(campaign.id)}>
            + Preparar sessão
          </button>
          {sessions.length === 0 && <p className="muted">Prepare uma sessão agora e deixe na gaveta até o dia do jogo.</p>}
          <SessionCards sessions={sessions} campaigns={[campaign]} onChanged={refresh} />
          <button type="button" className="link-danger" style={{ marginTop: 28 }} onClick={removeCampaign}>
            Apagar campanha
          </button>
        </>
      )}
      {current === "journal" && <Journal campaign={campaign} entries={entries} isGM={isGM} />}
      {current === "plots" && <Plots campaign={campaign} entries={entries} />}
      {current === "mural" && <Mural campaign={campaign} entries={entries} isGM={isGM} />}
    </main>
  );
}
