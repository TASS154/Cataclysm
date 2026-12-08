import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { RESOURCES, resourceMax } from "../utils/rampageRules";
import { isFromActiveSystem } from "../systems";
import { confirmDialog, notifyError, toast } from "../ui/feedback";

const HP = RESOURCES.find((r) => r.key === "hp");

/** Fichas engavetadas: criaturas e personagens prontos, fora da lista principal. */
export default function BestiaryPage({ store, onDelete }) {
  const navigate = useNavigate();
  const { characters, createCharacter, selectCharacter, patchCharacter } = store;
  const [name, setName] = useState("");
  const [hp, setHp] = useState("");
  const [filter, setFilter] = useState("");
  const shelved = characters.filter((c) => c.shelved && isFromActiveSystem(c));
  const shown = shelved
    .filter((c) => String(c.name || "").toLowerCase().includes(filter.toLowerCase()))
    .sort((a, b) => String(a.name).localeCompare(String(b.name), "pt-BR"));

  const open = (id) => {
    selectCharacter(id);
    navigate("/");
  };

  const create = async (e) => {
    e.preventDefault();
    const life = Math.max(1, Number(hp) || 10);
    try {
      const id = await createCharacter({ name: name.trim(), isMain: false, shelved: true, bars: { hp: life, [HP?.maxKey || "maxHp"]: life } });
      toast(`"${name.trim()}" está no bestiário.`, "success", { action: { label: "Abrir ficha", onClick: () => open(id) } });
      setName("");
      setHp("");
    } catch (err) {
      notifyError("Não foi possível criar: " + err.message);
    }
  };

  const unshelve = async (c) => {
    const ok = await confirmDialog(`Tirar "${c.name}" da gaveta?`, {
      message: "A ficha volta para a lista principal.",
      confirmLabel: "Tirar da gaveta",
    });
    if (ok) patchCharacter(c.id, { shelved: false }).catch((err) => notifyError(err.message));
  };

  return (
    <main className="page view-enter">
      <div className="page-head">
        <button type="button" className="btn-outline" onClick={() => navigate("/")}>
          ← Voltar
        </button>
        <h1>Bestiário</h1>
      </div>
      <form className="page-form" onSubmit={create}>
        <input className="input-login" required maxLength={80} placeholder="Nome da criatura" aria-label="Nome da criatura" value={name} onChange={(e) => setName(e.target.value)} />
        <input type="number" min={1} className="input-login input-number" placeholder="Vida" aria-label="Vida" value={hp} onChange={(e) => setHp(e.target.value)} />
        <button type="submit" className="btn-primary">
          Criar
        </button>
      </form>
      {shelved.length === 0 && (
        <p className="muted">
          As fichas daqui não aparecem na lista principal. Crie uma acima, ou abra uma ficha que já existe e use "Engavetar".
        </p>
      )}
      {shelved.length > 8 && (
        <input className="input-login" style={{ marginBottom: 14 }} placeholder="Procurar" aria-label="Procurar no bestiário" value={filter} onChange={(e) => setFilter(e.target.value)} />
      )}
      <ul className="card-list">
        {shown.map((c) => (
          <li key={c.id} className="card creature">
            {c.image ? <img className="avatar avatar--lg" src={c.image} alt="" /> : <span className="avatar avatar--lg">{(c.name || "?").charAt(0).toUpperCase()}</span>}
            <div>
              <div className="card-head">
                <strong>{c.name || "Sem nome"}</strong>
                <small>
                  Nível {c.level || 1}
                  {HP ? ` · ${HP.label} ${resourceMax(HP, c)}` : ""}
                </small>
              </div>
              <div className="card-actions">
                <button type="button" className="btn-primary" onClick={() => open(c.id)}>
                  Abrir ficha
                </button>
                <button
                  type="button"
                  className="btn-outline"
                  onClick={() => createCharacter({ ...c, name: `${c.name} (cópia)`, createdAt: Date.now() }).catch((err) => notifyError(err.message))}
                >
                  Duplicar
                </button>
                <button type="button" className="btn-outline" onClick={() => unshelve(c)}>
                  Tirar da gaveta
                </button>
                <button type="button" className="btn-danger" onClick={() => onDelete(c)}>
                  Apagar
                </button>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </main>
  );
}
