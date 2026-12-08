import React, { useState } from "react";
import { ABILITY_TYPES, DICE_EXAMPLE, abilityType, canSpendResource, getResource, resourceName } from "../utils/rampageRules";
import AutoTextarea from "../ui/AutoTextarea";
import DiceChips from "./DiceChips";
import "./AbilityCard.css";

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
  const baseCost = typeof ability.cost === "number" ? ability.cost : (typeof ability.cost === "string" ? (Number(ability.cost) || 0) : 0);
  const cost = getEffectiveCost ? getEffectiveCost(ability) : baseCost;
  const type = abilityType(ability.type);
  const resource = getResource(type.resource);
  const currentResource = Number(sheet?.bars?.[resource?.key]) || 0;
  const overheatBlocked = !!resource && !canSpendResource(sheet, resource.key);
  const canUse = !resource || baseCost <= 0 || (currentResource >= cost && !overheatBlocked);
  const useHint = [baseCost > 0 && resource && `gasta ${cost !== baseCost ? `${cost} (${baseCost} base)` : cost} de ${resourceName(resource)}`, dice && `rola ${dice}`]
    .filter(Boolean)
    .join(" e ");
  const [isExpanded, setIsExpanded] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [editData, setEditData] = useState(ability);
  const editResource = getResource(abilityType(editData.type).resource);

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
                placeholder={`Dado (ex: ${DICE_EXAMPLE})`}
                onChange={(e) => onUpdate(ability.id, { damage: e.target.value })}
                onBlur={onSave}
              />
            </div>
            <DiceChips text={`${ability.description || ""}\n${ability.effect || ""}`} title={ability.title} />
            <div className="ability-controls-bottom">
              <select
                value={type.value}
                onChange={(e) => onUpdate(ability.id, { type: e.target.value })}
                className="ability-select"
                onBlur={onSave}
              >
                {ABILITY_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </select>
              {type.fields && (
                <select
                  value={ability.field || ""}
                  onChange={(e) => onUpdate(ability.id, { field: e.target.value })}
                  className="ability-select"
                  onBlur={onSave}
                  title="Campo da magia"
                >
                  <option value="">Campo</option>
                  {type.fields.map((f) => (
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
                  placeholder={`ex: 1d8+2 ou ${DICE_EXAMPLE}`}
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
                  {editResource ? `Gasta pontos de ${resourceName(editResource)}` : "Este tipo de habilidade não gasta nenhuma barra"}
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
                  value={abilityType(editData.type).value}
                  onChange={(e) => setEditData({ ...editData, type: e.target.value })}
                  className="input-login"
                >
                  {ABILITY_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>{t.label}</option>
                  ))}
                </select>
              </div>
              {abilityType(editData.type).fields && (
                <div className="form-group">
                  <label>Campo da magia</label>
                  <select
                    value={editData.field || ""}
                    onChange={(e) => setEditData({ ...editData, field: e.target.value })}
                    className="input-login"
                  >
                    <option value="">Selecione</option>
                    {abilityType(editData.type).fields.map((f) => (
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

