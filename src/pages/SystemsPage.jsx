import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useUser } from "../context/UserContext";
import { deleteCustomSystem, listCustomSystems, newSystemId, saveCustomSystem, switchSystem } from "../services/systemService";
import { listSystems, system } from "../systems";
import { TEMPLATES, fillSystem } from "../systems/custom";
import { isMestreAccount } from "../utils/mestreAccount";
import { confirmDialog, notifyError, openDialog } from "../ui/feedback";

/** Sistemas de regras disponíveis: os que vêm no app e os criados pela tela. */
export default function SystemsPage({ onBeforeSwitch }) {
  const navigate = useNavigate();
  const { username } = useUser();
  const canGm = isMestreAccount(username);
  const [custom, setCustom] = useState(null);

  const refresh = useCallback(() => {
    listCustomSystems()
      .then(setCustom)
      .catch((err) => {
        setCustom((list) => list || []);
        notifyError("Não foi possível carregar os sistemas: " + err.message);
      });
  }, []);
  useEffect(refresh, [refresh]);

  const create = async (data) => {
    try {
      const saved = await saveCustomSystem({ ...fillSystem(data), id: newSystemId(), ownerUsername: username });
      navigate(`/sistemas/${saved.id}`);
    } catch (err) {
      notifyError("Não foi possível criar o sistema: " + err.message);
    }
  };

  const start = async () => {
    const picked = await openDialog({
      title: "Começar de onde?",
      message: "Tudo pode ser mudado depois.",
      choices: TEMPLATES.map((t) => ({ value: t.id, label: t.name, hint: t.hint, tone: "outline" })),
    });
    const template = TEMPLATES.find((t) => t.id === picked);
    if (template) create({ ...template.data, name: "Meu sistema" });
  };

  const use = async (s) => {
    const ok = await confirmDialog(`Usar ${s.name}?`, {
      message: "Vale neste navegador, e a página recarrega. Cada ficha fica guardada no sistema em que foi feita.",
      confirmLabel: "Usar",
    });
    if (!ok) return;
    await onBeforeSwitch();
    switchSystem(s.id).catch((err) => notifyError(err.message));
  };

  const remove = async (s) => {
    const ok = await confirmDialog(`Apagar o sistema "${s.name}"?`, {
      message: "Não dá para desfazer. As fichas feitas com ele continuam salvas, mas só abrem em quem já estiver usando esse sistema.",
      confirmLabel: "Apagar sistema",
      danger: true,
    });
    if (ok) deleteCustomSystem(s.id).then(refresh, (err) => notifyError("Não foi possível apagar: " + err.message));
  };

  return (
    <main className="page view-enter">
      <div className="page-head">
        <button type="button" className="btn-outline" onClick={() => navigate("/")}>
          ← Voltar
        </button>
        <h1>Sistemas de regras</h1>
        {canGm && (
          <button type="button" className="btn-primary" onClick={start}>
            Criar sistema
          </button>
        )}
      </div>
      <p className="muted" style={{ marginBottom: 18 }}>
        O sistema define atributos, barras, contas e regras. Quem entra numa sessão é avisado se estiver usando outro.
      </p>
      <ul className="card-list">
        {[...listSystems(), ...(custom || [])].map((s) => {
          const mine = canGm && s.ownerUsername === username;
          return (
            <li key={s.id} className="card">
              <div className="card-head">
                <strong>{s.name}</strong>
                <small>{s.id === system.id ? "Em uso" : s.ownerUsername ? `Por ${s.ownerUsername}` : "Já vem no app"}</small>
              </div>
              {s.description && <p className="muted">{s.description}</p>}
              <div className="card-actions">
                {s.id !== system.id && (
                  <button type="button" className="btn-primary" onClick={() => use(s)}>
                    Usar
                  </button>
                )}
                {mine && (
                  <button type="button" className="btn-outline" onClick={() => navigate(`/sistemas/${s.id}`)}>
                    Editar
                  </button>
                )}
                {s.ownerUsername && canGm && (
                  <button type="button" className="btn-outline" onClick={() => create({ ...s, name: `${s.name} (cópia)` })}>
                    Copiar
                  </button>
                )}
                {mine && s.id !== system.id && (
                  <button type="button" className="btn-danger" onClick={() => remove(s)}>
                    Apagar
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {custom === null && (
        <div className="skeleton-list" role="status" aria-label="Carregando sistemas">
          <i />
        </div>
      )}
    </main>
  );
}
