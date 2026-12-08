import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import DrawPad from "../components/DrawPad";
import { useUser } from "../context/UserContext";
import { ART_DICE, MATERIALS, MAX_ART, PRESETS, artSize, getMaterial, loadSkin, normalizeSet } from "../dice/diceSets";
import { faceOutline } from "../dice/faces";
import { getSolid } from "../dice/solids";
import { chooseDiceSet, deleteDiceSet, saveDiceSet, subscribeActiveSetId, subscribeDiceSets } from "../services/diceSetService";
import { blobToCompressedDataUrl } from "../utils/imageCompress";
import { confirmDialog, notifyError, toast } from "../ui/feedback";
import "./DiceSetsPage.css";

const sidesOf = (die) => (die === "all" ? 20 : Number(die.slice(1)));

/** O dado girando com a aparência do rascunho. */
function Preview({ set, sides }) {
  const ref = useRef(null);
  const [preview, setPreview] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let made = null;
    import("../dice/diceBox")
      .then((box) => {
        if (!active) return;
        made = box.createPreview(ref.current);
        setPreview(made);
      })
      .catch((err) => {
        console.warn("Prévia 3D indisponível:", err);
        if (active) setFailed(true);
      });
    return () => {
      active = false;
      made?.destroy();
    };
  }, []);

  useEffect(() => {
    if (!preview) return;
    let active = true;
    loadSkin(set).then((skin) => active && preview.show(sides, skin));
    return () => {
      active = false;
    };
  }, [preview, set, sides]);

  if (failed) return <p className="muted">Este aparelho não mostra a prévia em 3D, mas o conjunto funciona para os outros.</p>;
  return <canvas ref={ref} className="dice-preview" role="img" aria-label={`Prévia do d${sides}`} />;
}

function Editor({ username, draft, onClose }) {
  const [set, setSet] = useState(() => ({ ...normalizeSet(draft), id: draft.id || "" }));
  const [die, setDie] = useState("all");
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const change = (patch) => {
    setDirty(true);
    setSet((s) => ({ ...s, ...(typeof patch === "function" ? patch(s) : patch) }));
  };
  const solid = getSolid(sidesOf(die));

  const uploadBackground = async (file) => {
    if (!file) return;
    try {
      change({ background: await blobToCompressedDataUrl(file, { maxSide: 512 }) });
    } catch (err) {
      notifyError("Não foi possível abrir a imagem: " + err.message);
    }
  };

  const save = async () => {
    if (artSize(set) > MAX_ART) return notifyError("Os desenhos passaram do tamanho permitido. Limpe o de algum dado.");
    setBusy(true);
    try {
      const id = await saveDiceSet(username, set);
      await chooseDiceSet(username, id);
      toast("Dados salvos e em uso.", "success");
      onClose();
    } catch (err) {
      notifyError("Não foi possível salvar: " + err.message);
      setBusy(false);
    }
  };

  const leave = async () => {
    if (!dirty || (await confirmDialog("Sair sem salvar?", { message: "O que você mudou neste conjunto se perde.", confirmLabel: "Sair", danger: true }))) onClose();
  };

  return (
    <div className="dice-editor">
      <div className="dice-editor-preview">
        <Preview set={set} sides={sidesOf(die)} />
      </div>
      <div className="dice-editor-fields">
        <label className="ui-dialog-field">
          <span>Nome do conjunto</span>
          <input className="input-login" maxLength={60} value={set.name} onChange={(e) => change({ name: e.target.value })} />
        </label>
        <div className="dice-editor-row">
          <label className="ui-dialog-field">
            <span>Cor do dado</span>
            <input type="color" className="input-color" value={set.color} onChange={(e) => change({ color: e.target.value })} />
          </label>
          <label className="ui-dialog-field">
            <span>Cor do número</span>
            <input type="color" className="input-color" value={set.ink} onChange={(e) => change({ ink: e.target.value })} />
          </label>
          <label className="ui-dialog-field">
            <span>Material</span>
            <select className="input-login" value={set.material} onChange={(e) => change({ material: e.target.value })}>
              {MATERIALS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="image-field">
          {set.background && <img src={set.background} alt="" />}
          <label className="btn-outline library-upload">
            {set.background ? "Trocar imagem de fundo" : "Imagem de fundo"}
            <input
              type="file"
              accept="image/*"
              onChange={(e) => {
                uploadBackground(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
          {set.background && (
            <button type="button" className="icon-btn" aria-label="Tirar imagem de fundo" onClick={() => change({ background: "" })}>
              ×
            </button>
          )}
        </div>
      </div>

      <section className="dice-editor-art">
        <h2>Desenho</h2>
        <div className="segmented" role="group" aria-label="Em qual dado desenhar">
          {ART_DICE.map((d) => (
            <button key={d} type="button" aria-pressed={die === d} onClick={() => setDie(d)}>
              {d === "all" ? "Todos" : d}
              {set.art[d] ? " ✎" : ""}
            </button>
          ))}
        </div>
        <p className="muted">
          {die === "all"
            ? "Aparece em cada face de todos os dados."
            : `Só no ${die}${die === "d10" ? " e no d100" : ""}. Vazio, ele usa o desenho de “Todos”.`}{" "}
          O número fica por cima, {die === "d4" ? "nos círculos" : "no círculo"}.
        </p>
        <DrawPad
          key={die}
          value={set.art[die]}
          outline={faceOutline(solid, solid.faces[0])}
          corners={die === "d4"}
          color={set.color}
          background={set.background}
          onChange={(image) => change((s) => ({ art: { ...s.art, [die]: image } }))}
        />
      </section>

      <div className="dice-editor-actions">
        <button type="button" className="btn-primary" disabled={busy} onClick={save}>
          {busy ? "Salvando…" : "Salvar e usar"}
        </button>
        <button type="button" className="btn-outline" disabled={busy} onClick={leave}>
          Cancelar
        </button>
      </div>
    </div>
  );
}

/** Amostra plana do conjunto, para a lista. */
function Swatch({ set }) {
  return (
    <span className="dice-swatch" style={{ backgroundColor: set.color, color: set.ink, backgroundImage: set.background ? `url(${set.background})` : undefined }} aria-hidden="true">
      {(set.art?.d20 || set.art?.all) && <img src={set.art.d20 || set.art.all} alt="" />}
      <b>20</b>
    </span>
  );
}

/** Conjuntos de dados da pessoa. Todos na mesa veem o que estiver em uso. */
export default function DiceSetsPage() {
  const navigate = useNavigate();
  const { username } = useUser();
  const [sets, setSets] = useState(null);
  const [activeId, setActiveId] = useState("");
  const [draft, setDraft] = useState(null);

  useEffect(() => {
    const stops = [
      subscribeDiceSets(username, setSets, (err) => {
        setSets((list) => list || []);
        notifyError("Não foi possível carregar os dados: " + err.message);
      }),
      subscribeActiveSetId(username, setActiveId),
    ];
    return () => stops.forEach((stop) => stop());
  }, [username]);

  const choose = (id) => chooseDiceSet(username, id).catch((err) => notifyError("Não foi possível trocar: " + err.message));
  const remove = async (set) => {
    const ok = await confirmDialog(`Apagar o conjunto "${set.name}"?`, { message: "Não dá para desfazer.", confirmLabel: "Apagar", danger: true });
    if (!ok) return;
    if (set.id === activeId) await choose("");
    deleteDiceSet(username, set.id).catch((err) => notifyError("Não foi possível apagar: " + err.message));
  };
  const inUse = (sets || []).some((s) => s.id === activeId) ? activeId : "";

  return (
    <main className="page view-enter">
      <div className="page-head">
        {!draft && (
          <button type="button" className="btn-outline" onClick={() => navigate(-1)}>
            ← Voltar
          </button>
        )}
        <h1>{draft ? (draft.id ? "Editar dados" : "Novo conjunto") : "Meus dados"}</h1>
      </div>
      {draft ? (
        <Editor username={username} draft={draft} onClose={() => setDraft(null)} />
      ) : (
        <>
          <p className="muted">Quem está com a animação 3D vê os seus dados quando você rola.</p>
          {sets === null ? (
            <div className="skeleton-list" role="status" aria-label="Carregando dados">
              <i />
            </div>
          ) : (
            <ul className="card-list">
              <li className="card creature">
                <span className="dice-swatch" aria-hidden="true">
                  <b>20</b>
                </span>
                <div>
                  <strong>Dados do sistema</strong>
                  <div className="card-actions">
                    <button type="button" className={inUse ? "btn-outline" : "btn-primary"} disabled={!inUse} onClick={() => choose("")}>
                      {inUse ? "Usar" : "Em uso"}
                    </button>
                  </div>
                </div>
              </li>
              {sets.map((s) => (
                <li key={s.id} className="card creature">
                  <Swatch set={s} />
                  <div>
                    <strong>{s.name}</strong> <small className="muted">{getMaterial(s.material).label}</small>
                    <div className="card-actions">
                      <button type="button" className={inUse === s.id ? "btn-primary" : "btn-outline"} disabled={inUse === s.id} onClick={() => choose(s.id)}>
                        {inUse === s.id ? "Em uso" : "Usar"}
                      </button>
                      <button type="button" className="btn-outline" onClick={() => setDraft(s)}>
                        Editar
                      </button>
                      <button type="button" className="btn-danger" onClick={() => remove(s)}>
                        Apagar
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <h2 className="dice-new-title">Criar um conjunto</h2>
          <div className="dice-presets">
            <button type="button" onClick={() => setDraft({})}>
              <span className="dice-swatch" aria-hidden="true">
                <b>+</b>
              </span>
              Do zero
            </button>
            {PRESETS.map((p) => (
              <button key={p.name} type="button" onClick={() => setDraft(p)}>
                <Swatch set={p} />
                {p.name}
              </button>
            ))}
          </div>
        </>
      )}
    </main>
  );
}
