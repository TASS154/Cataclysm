import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import PendingRecording from "../components/PendingRecording";
import { useUser } from "../context/UserContext";
import { downloadBlob } from "../recording/archive";
import {
  deleteSavedRecording,
  loadRecording,
  renameRecording,
  subscribePendingSessions,
  subscribeRecordings,
} from "../services/recordingService";
import { confirmDialog, notifyError } from "../ui/feedback";

const megabytes = (bytes) => `${(bytes / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MB`;
const duration = (seconds) => {
  const minutes = Math.max(1, Math.round(seconds / 60));
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)}h${String(minutes % 60).padStart(2, "0")}`;
};

function Recording({ recording, username }) {
  const [progress, setProgress] = useState(null);
  const [url, setUrl] = useState("");
  const [name, setName] = useState(recording.name);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);

  const load = async (onReady) => {
    setProgress(0);
    try {
      onReady(await loadRecording(username, recording, setProgress));
    } catch (err) {
      notifyError("Não foi possível abrir a gravação: " + err.message);
    } finally {
      setProgress(null);
    }
  };
  const rename = () => {
    const next = name.trim();
    if (!next) setName(recording.name);
    else if (next !== recording.name) {
      renameRecording(username, recording.id, next).catch((err) => notifyError("Não foi possível salvar: " + err.message));
    }
  };
  const remove = async () => {
    const ok = await confirmDialog(`Apagar "${recording.name}" da conta?`, {
      message: "Não dá para desfazer. O arquivo que já foi baixado no seu aparelho continua lá.",
      confirmLabel: "Apagar gravação",
      danger: true,
    });
    if (ok) deleteSavedRecording(username, recording).catch((err) => notifyError("Não foi possível apagar: " + err.message));
  };

  return (
    <li className="card">
      <input
        className="card-title"
        aria-label="Nome da gravação"
        maxLength={80}
        value={name}
        onChange={(e) => setName(e.target.value)}
        onBlur={rename}
      />
      <small className="muted">
        {new Date(recording.at).toLocaleDateString("pt-BR")} · {duration(recording.seconds)} · {megabytes(recording.size)}
      </small>
      <p className="muted">{recording.people.join(", ")}</p>
      {url && <audio controls autoPlay src={url} style={{ width: "100%" }} />}
      <div className="card-actions">
        {!url && (
          <button
            type="button"
            className="btn-outline"
            disabled={progress !== null}
            onClick={() => load((blob) => setUrl(URL.createObjectURL(blob)))}
          >
            Ouvir
          </button>
        )}
        <button
          type="button"
          className="btn-primary"
          disabled={progress !== null}
          onClick={() => load((blob) => downloadBlob(blob, recording.name, recording.at))}
        >
          {progress === null ? "Baixar" : `Abrindo… ${Math.round(progress * 100)}%`}
        </button>
        <button type="button" className="btn-danger" disabled={progress !== null} onClick={remove}>
          Apagar
        </button>
      </div>
    </li>
  );
}

/** Gravações das mesas do mestre, guardadas na conta dele. */
export default function RecordingsPage() {
  const navigate = useNavigate();
  const { username } = useUser();
  const [recordings, setRecordings] = useState(null);
  const [pending, setPending] = useState([]);

  useEffect(() => {
    const stops = [
      subscribeRecordings(username, setRecordings, (err) => {
        setRecordings((list) => list || []);
        notifyError("Não foi possível carregar as gravações: " + err.message);
      }),
      subscribePendingSessions(username, setPending),
    ];
    return () => stops.forEach((stop) => stop());
  }, [username]);

  return (
    <main className="page view-enter">
      <div className="page-head">
        <button type="button" className="btn-outline" onClick={() => navigate("/")}>
          ← Voltar
        </button>
        <h1>Gravações</h1>
      </div>
      {pending.length > 0 && (
        <ul className="card-list" style={{ marginBottom: 24 }}>
          {pending.map((s) => (
            <li key={s.id} className="card">
              <div className="card-head">
                <strong>{s.name || "Sessão"}</strong>
                <small>{s.recording?.active ? "Gravando agora" : "Ainda não guardada"}</small>
              </div>
              <PendingRecording session={s} username={username} />
            </li>
          ))}
        </ul>
      )}
      {recordings === null && (
        <div className="skeleton-list" role="status" aria-label="Carregando gravações">
          <i />
        </div>
      )}
      {recordings?.length === 0 && <p className="muted">Quando você gravar uma mesa, o arquivo fica guardado aqui.</p>}
      {recordings?.length > 0 && (
        <>
          <p className="muted" style={{ marginBottom: 14 }}>
            Ocupando {megabytes(recordings.reduce((sum, r) => sum + r.size, 0))} no site. Para liberar espaço, apague as que você já baixou.
          </p>
          <ul className="card-list">
            {recordings.map((r) => (
              <Recording key={r.id} recording={r} username={username} />
            ))}
          </ul>
        </>
      )}
    </main>
  );
}
