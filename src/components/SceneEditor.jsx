import React, { useState } from "react";
import { TRACK_MODES } from "../utils/scenes";
import "./SceneEditor.css";

const toggled = (list, id) => (list?.includes(id) ? list.filter((x) => x !== id) : [...(list || []), id]);

function PickList({ title, items, selected, onToggle, empty }) {
  const [filter, setFilter] = useState("");
  const shown = items.filter((i) => String(i.name || "").toLowerCase().includes(filter.toLowerCase()));
  return (
    <fieldset className="pick-list">
      <legend>
        {title}
        {selected?.length > 0 && <small> ({selected.length})</small>}
      </legend>
      {items.length > 8 && (
        <input className="input-login" placeholder="Procurar" aria-label={`Procurar em ${title}`} value={filter} onChange={(e) => setFilter(e.target.value)} />
      )}
      {items.length === 0 && <p className="muted small">{empty}</p>}
      <div>
        {shown.map((item) => (
          <label key={item.id} className="pick-chip">
            <input type="checkbox" checked={!!selected?.includes(item.id)} onChange={() => onToggle(item.id)} />
            {item.name || "Sem nome"}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/**
 * Cenas de uma sessão: mapa, trilha e o que fica à mão em cada uma.
 * `fixedCount`: quantas cenas já existem na sessão. Elas não saem da ordem, porque os tokens guardam a posição da cena.
 */
export default function SceneEditor({ scenes, onChange, images, sounds, creatures, fixedCount = 0 }) {
  const [open, setOpen] = useState(0);
  const patch = (i, data) => onChange(scenes.map((s, j) => (j === i ? { ...s, ...data } : s)));

  return (
    <div className="scene-editor">
      {scenes.map((scene, i) => (
        <section key={i} className="scene-card">
          <button type="button" className="scene-card-head" aria-expanded={open === i} onClick={() => setOpen(open === i ? -1 : i)}>
            <span>
              {i + 1}. {scene.name || "Cena sem nome"}
            </span>
            <small>{open === i ? "Fechar" : "Editar"}</small>
          </button>
          {open === i && (
            <div className="scene-card-body">
              <label>
                Nome
                <input className="input-login" value={scene.name || ""} placeholder={`Cena ${i + 1}`} onChange={(e) => patch(i, { name: e.target.value })} />
              </label>
              <div className="scene-row">
                <label>
                  Largura
                  <input type="number" min={5} max={50} className="input-login" value={scene.mapWidth ?? 20} onChange={(e) => patch(i, { mapWidth: e.target.value })} />
                </label>
                <label>
                  Altura
                  <input type="number" min={5} max={50} className="input-login" value={scene.mapHeight ?? 15} onChange={(e) => patch(i, { mapHeight: e.target.value })} />
                </label>
              </div>
              <label>
                Fundo do mapa
                <select
                  className="input-login"
                  value={scene.backgroundImageId || ""}
                  onChange={(e) => patch(i, { backgroundImageId: e.target.value, ...(e.target.value ? { backgroundImageUrl: "" } : {}) })}
                >
                  <option value="">Sem imagem da biblioteca</option>
                  {images.map((img) => (
                    <option key={img.id} value={img.id}>
                      {img.name}
                    </option>
                  ))}
                </select>
              </label>
              {!scene.backgroundImageId && (
                <label>
                  Ou endereço de uma imagem
                  <input
                    className="input-login"
                    placeholder="https://…"
                    value={scene.backgroundImageUrl?.startsWith("data:") ? "" : scene.backgroundImageUrl || ""}
                    onChange={(e) => patch(i, { backgroundImageUrl: e.target.value })}
                  />
                </label>
              )}
              <div className="scene-row">
                <label>
                  Trilha ao entrar na cena
                  <select className="input-login" value={scene.trackId || ""} onChange={(e) => patch(i, { trackId: e.target.value })}>
                    <option value="">Manter a que estiver tocando</option>
                    <option value="none">Silêncio</option>
                    {sounds.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Quando ela terminar
                  <select
                    className="input-login"
                    disabled={!scene.trackId || scene.trackId === "none"}
                    value={scene.trackMode || "loop"}
                    onChange={(e) => patch(i, { trackMode: e.target.value })}
                  >
                    {TRACK_MODES.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <PickList
                title="Fichas desta cena"
                items={creatures}
                selected={scene.creatureIds}
                onToggle={(id) => patch(i, { creatureIds: toggled(scene.creatureIds, id) })}
                empty="Crie fichas no Bestiário para escolher aqui."
              />
              <PickList
                title="Músicas e sons"
                items={sounds}
                selected={scene.soundIds}
                onToggle={(id) => patch(i, { soundIds: toggled(scene.soundIds, id) })}
                empty="Adicione sons em Imagens e sons."
              />
              <PickList
                title="Imagens para mostrar"
                items={images}
                selected={scene.imageIds}
                onToggle={(id) => patch(i, { imageIds: toggled(scene.imageIds, id) })}
                empty="Adicione imagens em Imagens e sons."
              />
              {scenes.length > 1 && i >= fixedCount && (
                <button type="button" className="btn-danger small" onClick={() => onChange(scenes.filter((_, j) => j !== i))}>
                  Remover cena
                </button>
              )}
            </div>
          )}
        </section>
      ))}
      <button
        type="button"
        className="btn-outline"
        onClick={() => {
          onChange([...scenes, { name: "", mapWidth: 20, mapHeight: 15 }]);
          setOpen(scenes.length);
        }}
      >
        + Nova cena
      </button>
    </div>
  );
}
