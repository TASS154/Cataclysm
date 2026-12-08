import React, { useState } from "react";
import { canSpendResource } from "../utils/rampageRules";
import AutoTextarea from "../ui/AutoTextarea";
import DiceChips from "./DiceChips";
import "./AbilityCard.css";

const MAGIC_FIELDS = [
  { value: "metamagia", label: "Metamagia" },
  { value: "manipulacao", label: "Manipulação" },
  { value: "invocacao", label: "Invocação" },
  { value: "conjuracao", label: "Conjuração" },
  { value: "transmutacao", label: "Transmutação" },
  { value: "abjuracao", label: "Abjuração" },
];

export default function AbilityCard({ 
  ability, 
  isFavorite, 
  onUpdate, 
  onRemove, 
  onToggleFavorite,
  onSave,
  onUse,
  sheet,
  getEffectiveCost,
  dice, // rolagem achada no campo Dado, ou ""
}) {
  const getResourceBar = (abilityType) => {
    if (abilityType === "inata") return "inata";
    if (abilityType === "magia") return "vigor";
    if (abilityType === "arte") return "ether";
    return null;
  };

  const getResourceName = (abilityType) => {
    if (abilityType === "inata") return "PE";
    if (abilityType === "magia") return "Vigor";
    if (abilityType === "arte") return "Éter";
    return "";
  };

  const baseCost = typeof ability.cost === "number" ? ability.cost : (typeof ability.cost === "string" ? (Number(ability.cost) || 0) : 0);
  const cost = getEffectiveCost ? getEffectiveCost(ability) : baseCost;
  const resourceBar = getResourceBar(ability.type);
  const currentResource = sheet?.bars?.[resourceBar] || 0;
  const spendKey = resourceBar === "inata" ? "pe" : resourceBar;
  const overheatBlocked = resourceBar && !canSpendResource(sheet, spendKey);
  const canUse = baseCost <= 0 || (currentResource >= cost && !overheatBlocked);
  const useHint = [baseCost > 0 && `gasta ${cost !== baseCost ? `${cost} (${baseCost} base)` : cost} de ${getResourceName(ability.type)}`, dice && `rola ${dice}`]
    .filter(Boolean)
    .join(" e ");
  const [isExpanded, setIsExpanded] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [editData, setEditData] = useState(ability);

  const handleSave = () => {
    onUpdate(ability.id, editData);
    onSave();
    setShowModal(false);
  };

  return (
    <>
      <div className={`ability-card ${isFavorite ? "favorite" : ""}`}>
        <div className="ability-header">
          <button 
            className="ability-expand-btn"
            onClick={() => setIsExpanded(!isExpanded)}
            aria-label={isExpanded ? "Recolher" : "Expandir"}
          >
            {isExpanded ? "▼" : "▶"}
          </button>
          <input
            className="ability-title"
            value={ability.title}
            onChange={(e) => onUpdate(ability.id, { title: e.target.value })}
            onBlur={onSave}
            placeholder="Nome da habilidade"
          />
          <button
            className={`favorite-btn ${isFavorite ? "active" : ""}`}
            onClick={() => onToggleFavorite(ability.id)}
            aria-label={isFavorite ? "Remover dos favoritos" : "Adicionar aos favoritos"}
          >
            {isFavorite ? "★" : "☆"}
          </button>
          <button
            className="ability-info-btn"
            onClick={() => { setEditData({ ...ability }); setShowModal(true); }}
            aria-label="Detalhes"
          >
            ⓘ
          </button>
          {(baseCost > 0 || dice) && onUse && (
            <button
              className="ability-use-btn"
              onClick={() => onUse(ability)}
              disabled={!canUse}
              aria-label="Usar habilidade"
              title={
                canUse
                  ? `Usar (${useHint})`
                  : overheatBlocked
                    ? "Overheat: recurso bloqueado"
                    : `Recurso insuficiente (${currentResource}/${cost})`
              }
            >
              Usar
            </button>
          )}
        </div>

        {isExpanded && (
          <div className="ability-expanded">
            <AutoTextarea
              className="ability-desc"
              rows={6}
              value={ability.description}
              placeholder="Descrição"
              onChange={(e) => onUpdate(ability.id, { description: e.target.value })}
              onBlur={onSave}
            />
            <div className="ability-bottom">
              <AutoTextarea
                className="ability-mini ability-mini--wide"
                rows={2}
                value={ability.effect || ""}
                placeholder="Efeito"
                onChange={(e) => onUpdate(ability.id, { effect: e.target.value })}
                onBlur={onSave}
              />
              <input
                className="ability-mini"
                value={ability.damage || ""}
                placeholder="Dado (ex: 1d8+FIS)"
                onChange={(e) => onUpdate(ability.id, { damage: e.target.value })}
                onBlur={onSave}
              />
            </div>
            <DiceChips text={`${ability.description || ""}\n${ability.effect || ""}`} title={ability.title} />
            <div className="ability-controls-bottom">
              <select
                value={ability.type}
                onChange={(e) => onUpdate(ability.id, { type: e.target.value })}
                className="ability-select"
                onBlur={onSave}
              >
                <option value="inata">Inata</option>
                <option value="magia">Magia</option>
                <option value="arte">Arte Divina</option>
              </select>
              {ability.type === "magia" && (
                <select
                  value={ability.field || ""}
                  onChange={(e) => onUpdate(ability.id, { field: e.target.value })}
                  className="ability-select"
                  onBlur={onSave}
                  title="Campo da magia"
                >
                  <option value="">Campo</option>
                  {MAGIC_FIELDS.map((f) => (
                    <option key={f.value} value={f.value}>{f.label}</option>
                  ))}
                </select>
              )}
              <button className="link-danger" onClick={() => onRemove(ability.id)}>
                Remover
              </button>
            </div>
          </div>
        )}
      </div>

      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal-content ability-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Detalhes da Habilidade</h3>
              <button className="modal-close" onClick={() => setShowModal(false)}>×</button>
            </div>
            <div className="modal-body">
              <div className="form-group">
                <label>Nome</label>
                <input
                  type="text"
                  value={editData.title}
                  onChange={(e) => setEditData({ ...editData, title: e.target.value })}
                  className="input-login"
                />
              </div>
              <div className="form-group">
                <label>Descrição</label>
                <AutoTextarea
                  value={editData.description || ""}
                  onChange={(e) => setEditData({ ...editData, description: e.target.value })}
                  className="input-login"
                  rows={7}
                />
              </div>
              <div className="form-group">
                <label>Efeito</label>
                <AutoTextarea
                  rows={3}
                  value={editData.effect || ""}
                  onChange={(e) => setEditData({ ...editData, effect: e.target.value })}
                  className="input-login"
                />
              </div>
              <div className="form-group">
                <label>Dado (rola ao usar)</label>
                <input
                  type="text"
                  value={editData.damage || ""}
                  onChange={(e) => setEditData({ ...editData, damage: e.target.value })}
                  className="input-login"
                  placeholder="ex: 1d8+2 ou 2d6+FIS"
                />
              </div>
              <div className="form-group">
                <label>Custo</label>
                <input
                  type="number"
                  value={typeof editData.cost === "number" ? editData.cost : (editData.cost === "" ? "" : Number(editData.cost) || 0)}
                  onChange={(e) => {
                    const value = e.target.value === "" ? "" : Number(e.target.value) || 0;
                    setEditData({ ...editData, cost: value });
                  }}
                  className="input-login"
                  placeholder="0"
                  min="0"
                />
                <div style={{ fontSize: "12px", color: "var(--muted)", marginTop: "4px" }}>
                  {editData.type === "inata" && "Gasta pontos de PE"}
                  {editData.type === "magia" && "Gasta pontos de Vigor"}
                  {editData.type === "arte" && "Gasta pontos de Éter"}
                </div>
                <label style={{ display: "block", marginTop: 8 }}>Som (URL da sua biblioteca)</label>
                <input
                  type="text"
                  className="input-login"
                  value={editData.soundUrl || ""}
                  onChange={(e) => setEditData({ ...editData, soundUrl: e.target.value })}
                  placeholder="https://... (opcional)"
                />
              </div>
              <div className="form-group">
                <label>Tipo</label>
                <select
                  value={editData.type}
                  onChange={(e) => setEditData({ ...editData, type: e.target.value })}
                  className="input-login"
                >
                  <option value="inata">Inata</option>
                  <option value="magia">Magia</option>
                  <option value="arte">Arte Divina</option>
                </select>
              </div>
              {editData.type === "magia" && (
                <div className="form-group">
                  <label>Campo da magia</label>
                  <select
                    value={editData.field || ""}
                    onChange={(e) => setEditData({ ...editData, field: e.target.value })}
                    className="input-login"
                  >
                    <option value="">Selecione</option>
                    {MAGIC_FIELDS.map((f) => (
                      <option key={f.value} value={f.value}>{f.label}</option>
                    ))}
                  </select>
                </div>
              )}
            </div>
            <div className="modal-footer">
              <button className="btn-primary" onClick={handleSave}>
                Salvar
              </button>
              <button className="btn-danger" onClick={() => setShowModal(false)}>
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

