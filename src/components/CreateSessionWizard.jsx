import React, { useEffect, useState } from "react";
import { useGmLibrary } from "../hooks/useGmLibrary";
import { listCampaigns } from "../services/campaignService";
import { copySessionContents, createSession, listGmSessions } from "../services/sessionService";
import { normalizeScene } from "../utils/scenes";
import { notifyError } from "../ui/feedback";
import SceneEditor from "./SceneEditor";
import "./CreateSessionWizard.css";

const day = (ms) => (ms ? new Date(ms).toLocaleDateString("pt-BR") : "");
const PARTS = [
  { id: "scenes", label: "Cenas, mapas e trilhas" },
  { id: "media", label: "Imagens, sons e fichas de cada cena" },
  { id: "tokens", label: "Tokens nos lugares" },
  { id: "areas", label: "Áreas, paredes e névoa" },
];

/** Cria uma sessão para abrir agora ou deixar pronta na gaveta. */
export default function CreateSessionWizard({ onClose, username, creatures, campaignId: initialCampaign = "", onCreated }) {
  const { images, sounds } = useGmLibrary(username);
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [customId, setCustomId] = useState("");
  const [campaigns, setCampaigns] = useState([]);
  const [campaignId, setCampaignId] = useState(initialCampaign);
  const [sessions, setSessions] = useState([]);
  const [sourceId, setSourceId] = useState("");
  const [parts, setParts] = useState(["scenes", "media"]);
  const [scenes, setScenes] = useState([{ name: "", mapWidth: 20, mapHeight: 15 }]);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([listCampaigns(username), listGmSessions(username)])
      .then(([all, mine]) => {
        setCampaigns(all.filter((c) => c.gmUsername === username));
        setSessions(mine);
      })
      .catch((err) => notifyError("Não foi possível carregar as campanhas: " + err.message));
  }, [username]);

  const candidates = sessions.filter((s) => !campaignId || s.campaignId === campaignId);
  const source = candidates.find((s) => s.id === sourceId);
  const withScenes = !!source && parts.includes("scenes");

  const goToScenes = () => {
    if (withScenes) {
      setScenes(
        source.mapSequence.map((scene, i) => {
          const full = normalizeScene(scene, i);
          return parts.includes("media") ? full : { ...full, imageIds: [], soundIds: [], creatureIds: [] };
        })
      );
    }
    setStep(1);
  };

  const create = async (shelved) => {
    setCreating(true);
    setError("");
    try {
      const fog = withScenes && parts.includes("areas") ? { ...source.sceneFog, [source.currentMapIndex || 0]: source.fogCells || [] } : {};
      const media = source && parts.includes("media");
      const id = await createSession(username, {
        name: name.trim() || "Sessão",
        customId,
        campaignId,
        shelved,
        mapSequence: scenes,
        sceneFog: fog,
        selectedImageIds: media ? source.selectedImageIds || [] : [],
        selectedSoundIds: media ? source.selectedSoundIds || [] : [],
      });
      if (withScenes) {
        await copySessionContents(source.id, id, { tokens: parts.includes("tokens"), areas: parts.includes("areas") }).catch((err) =>
          notifyError("A sessão foi criada, mas nem todos os tokens e áreas vieram: " + err.message)
        );
      }
      onCreated(id);
    } catch (err) {
      console.error(err);
      setError(err.message || "Erro ao criar sessão.");
      setCreating(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content session-wizard scene-modal" role="dialog" aria-labelledby="wizard-title" onClick={(e) => e.stopPropagation()}>
        <div className="session-wizard-header">
          <h2 id="wizard-title">{step === 0 ? "Nova sessão" : "Cenas da sessão"}</h2>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Fechar">
            ×
          </button>
        </div>

        <div className="session-wizard-body">
          {step === 0 ? (
            <>
              <div className="form-group">
                <label htmlFor="wizard-name">Nome da sessão</label>
                <input id="wizard-name" className="input-login" value={name} placeholder="Sessão" onChange={(e) => setName(e.target.value)} />
              </div>
              <div className="form-group">
                <label htmlFor="wizard-campaign">Campanha</label>
                <select
                  id="wizard-campaign"
                  className="input-login"
                  value={campaignId}
                  onChange={(e) => {
                    setCampaignId(e.target.value);
                    setSourceId("");
                  }}
                >
                  <option value="">Nenhuma (apagada depois de 6 horas sem ninguém)</option>
                  {campaigns.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              {candidates.length > 0 && (
                <div className="form-group">
                  <label htmlFor="wizard-source">Aproveitar de outra sessão</label>
                  <select id="wizard-source" className="input-login" value={sourceId} onChange={(e) => setSourceId(e.target.value)}>
                    <option value="">Começar do zero</option>
                    {candidates.map((s, i) => (
                      <option key={s.id} value={s.id}>
                        {s.name} {day(s.openedAt)}
                        {i === 0 ? " (mais recente)" : ""}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {source && (
                <fieldset className="check-list">
                  <legend>O que trazer</legend>
                  {PARTS.map((part) => (
                    <label key={part.id}>
                      <input
                        type="checkbox"
                        // Tokens, áreas e mídia pertencem a uma cena: sem as cenas, não há onde colocar.
                        disabled={part.id !== "scenes" && !parts.includes("scenes")}
                        checked={parts.includes(part.id) && (part.id === "scenes" || parts.includes("scenes"))}
                        onChange={() => setParts((list) => (list.includes(part.id) ? list.filter((x) => x !== part.id) : [...list, part.id]))}
                      />
                      {part.label}
                    </label>
                  ))}
                </fieldset>
              )}
              <div className="form-group">
                <label htmlFor="wizard-code">Código da sessão (opcional)</label>
                <input id="wizard-code" className="input-login" value={customId} placeholder="mesa-sabado" onChange={(e) => setCustomId(e.target.value)} />
              </div>
            </>
          ) : (
            <SceneEditor
              scenes={scenes}
              onChange={setScenes}
              images={images}
              sounds={sounds}
              creatures={creatures}
              fixedCount={withScenes ? source.mapSequence.length : 0}
            />
          )}
        </div>

        {error && <div className="error-message">{error}</div>}
        <div className="session-wizard-footer">
          {step === 0 ? (
            <button type="button" className="btn-primary" onClick={goToScenes}>
              Escolher cenas
            </button>
          ) : (
            <>
              <button type="button" className="btn-outline" onClick={() => setStep(0)} disabled={creating}>
                Voltar
              </button>
              <button type="button" className="btn-outline" onClick={() => create(true)} disabled={creating}>
                Deixar na gaveta
              </button>
              <button type="button" className="btn-primary" onClick={() => create(false)} disabled={creating}>
                {creating ? "Criando…" : "Abrir agora"}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
