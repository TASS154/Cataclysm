import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useUser } from "../context/UserContext";
import { getCustomSystem, saveCustomSystem, switchSystem } from "../services/systemService";
import { cacheSystem, system } from "../systems";
import {
  BAR_COLORS,
  D20_MODIFIER,
  HP_DICE,
  ITEMS,
  LIMITS,
  buildPack,
  fillSystem,
  finishSystem,
  systemWarnings,
  validateSystem,
  withKeys,
} from "../systems/custom";
import AutoTextarea from "../ui/AutoTextarea";
import { confirmDialog, notifyError, toast } from "../ui/feedback";
import "./SystemEditorPage.css";

const TABS = [
  { id: "basico", label: "Básico" },
  { id: "ficha", label: "Ficha" },
  { id: "jogo", label: "Jogo" },
  { id: "textos", label: "Textos" },
];

/** Lista de itens com adicionar, remover e subir. `children(item, patch)` desenha os campos de cada um. */
function ItemList({ name, items, onChange, blank, addLabel, max, locked = () => false, children }) {
  const moveUp = (i) => {
    const next = [...items];
    [next[i - 1], next[i]] = [next[i], next[i - 1]];
    onChange(next);
  };
  return (
    <>
      <ul className="sys-list">
        {items.map((item, i) => (
          <li key={i}>
            <div className="sys-fields">{children(item, (patch) => onChange(items.map((x, n) => (n === i ? { ...x, ...patch } : x))))}</div>
            <div className="sys-item-actions">
              <button type="button" className="icon-btn" disabled={i === 0} aria-label={`Subir ${name} ${i + 1}`} onClick={() => moveUp(i)}>
                ↑
              </button>
              {!locked(item) && (
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={`Remover ${name} ${i + 1}`}
                  onClick={() => onChange(items.filter((_, n) => n !== i))}
                >
                  ×
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
      <button type="button" className="btn-outline small" disabled={items.length >= max} onClick={() => onChange([...items, { ...blank }])}>
        {addLabel}
      </button>
    </>
  );
}

function Field({ label, children, className = "" }) {
  return (
    <label className={`sys-field ${className}`}>
      <span>{label}</span>
      {children}
    </label>
  );
}

function Text({ label, value, onChange, className, ...props }) {
  return (
    <Field label={label} className={className}>
      <input className="input-login" maxLength={80} value={value ?? ""} onChange={(e) => onChange(e.target.value)} {...props} />
    </Field>
  );
}

function Whole({ min, onChange, ...props }) {
  return (
    <Text {...props} type="number" min={min} onChange={(v) => onChange(v === "" ? "" : Math.max(min ?? -999, Math.floor(Number(v))))} />
  );
}

function Check({ label, checked, onChange }) {
  return (
    <label className="sys-check">
      <input type="checkbox" checked={!!checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

/** Como uma ficha nova fica com as contas atuais. */
function Preview({ draft }) {
  const { sheet } = useMemo(() => buildPack(withKeys(draft)), [draft]);
  const stats = Object.fromEntries(sheet.attributes.map((a) => [a.key, a.initial]));
  const fresh = { level: sheet.newSheet.level, stats };
  return (
    <section className="card sys-preview">
      <h2>Ficha nova, nível {fresh.level}</h2>
      <div className="sys-preview-stats">
        {sheet.attributes.map((a) => (
          <span key={a.key}>
            <small>{a.label || "?"}</small>
            <strong>{a.initial}</strong>
            {sheet.rollValue && <small>soma {sheet.rollValue(a.initial)}</small>}
          </span>
        ))}
      </div>
      <div className="sys-preview-line">
        <span>Teste</span>
        <strong>{draft.rollUnder ? `${draft.test}, até o valor` : `${draft.test} + valor`}</strong>
      </div>
      {sheet.resources.map((r) => (
        <div key={r.key} className="sys-preview-line">
          <span>{r.label || "Sem nome"}</span>
          <strong>{r.defaultMax(fresh)}</strong>
          <i className={r.color} />
        </div>
      ))}
      {sheet.derived.map((d) => (
        <div key={d.key} className="sys-preview-line">
          <span>{d.label || "Sem nome"}</span>
          <strong>{d.compute(fresh, (k) => stats[k] || 0)}</strong>
        </div>
      ))}
    </section>
  );
}

export default function SystemEditorPage({ onBeforeSwitch }) {
  const { systemId } = useParams();
  const { username } = useUser();
  const navigate = useNavigate();
  const [saved, setSaved] = useState(undefined); // undefined: carregando; null: não existe
  const [draft, setDraft] = useState(null);
  const [errors, setErrors] = useState([]);
  const [tab, setTab] = useState("basico");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setSaved(undefined);
    getCustomSystem(systemId)
      .then((data) => {
        setDraft(data && fillSystem(data));
        setSaved(data);
      })
      .catch((err) => {
        setSaved(null);
        notifyError("Não foi possível abrir o sistema: " + err.message);
      });
  }, [systemId]);

  const warnings = useMemo(() => (draft ? systemWarnings(draft) : []), [draft]);
  const dirty = !!saved && JSON.stringify(draft) !== JSON.stringify(fillSystem(saved));
  useEffect(() => {
    if (!dirty) return;
    const warn = (e) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  if (saved === undefined) {
    return (
      <div className="app-loading" role="status">
        <span className="app-spinner" /> Carregando…
      </div>
    );
  }
  if (!saved || saved.ownerUsername !== username) {
    return (
      <main className="page">
        <p>{saved ? "Só quem criou este sistema pode editar. Na lista, dá para fazer uma cópia dele." : "Este sistema não existe mais."}</p>
        <button type="button" className="btn-outline" onClick={() => navigate("/sistemas")}>
          Ver sistemas
        </button>
      </main>
    );
  }

  const set = (patch) => setDraft((d) => ({ ...d, ...patch }));
  const setLevelUp = (patch) => set({ levelUp: { ...draft.levelUp, ...patch } });
  const setFocus = (patch) => set({ focus: { ...draft.focus, ...patch } });
  const setSpecial = (patch) => set({ special: { ...draft.special, ...patch } });
  const listProps = (list) => ({
    items: draft[list],
    max: LIMITS[list],
    blank: ITEMS[list],
    onChange: (items) => set({ [list]: items }),
  });
  const keyed = withKeys(draft);

  const back = async () => {
    const leave =
      !dirty ||
      (await confirmDialog("Sair sem salvar?", {
        message: "As mudanças feitas aqui serão perdidas.",
        confirmLabel: "Sair sem salvar",
        danger: true,
      }));
    if (leave) navigate("/sistemas");
  };

  const save = async () => {
    const found = validateSystem(draft);
    setErrors(found);
    if (found.length) {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return null;
    }
    setBusy(true);
    try {
      const result = await saveCustomSystem(finishSystem(draft));
      setDraft(fillSystem(result));
      setSaved(result);
      return result;
    } catch (err) {
      notifyError("Não foi possível salvar: " + err.message);
      return null;
    } finally {
      setBusy(false);
    }
  };

  const onSave = async () => {
    const result = await save();
    if (!result) return;
    if (result.id !== system.id) {
      toast("Sistema salvo.", "success");
      return;
    }
    cacheSystem(result);
    toast("Sistema salvo. Recarregue para ver na ficha.", "success", {
      duration: 12000,
      action: { label: "Recarregar", onClick: () => window.location.reload() },
    });
  };

  const saveAndUse = async () => {
    if (!(await save())) return;
    await onBeforeSwitch();
    switchSystem(systemId).catch((err) => notifyError(err.message));
  };

  const siglas = draft.attributes.map((a) => a.label).filter(Boolean);
  const modifierKind = !draft.modifier ? "value" : draft.modifier === D20_MODIFIER ? "d20" : "own";

  return (
    <main className="page sys-page view-enter">
      <div className="page-head">
        <button type="button" className="btn-outline" onClick={back}>
          ← Voltar
        </button>
        <h1>{draft.name || "Sistema sem nome"}</h1>
      </div>
      {errors.length > 0 && (
        <div className="card sys-errors" role="alert">
          <strong>Falta acertar antes de salvar:</strong>
          <ul>
            {errors.map((e, i) => (
              <li key={i}>
                <button type="button" className="sys-error-link" onClick={() => setTab(e.tab)}>
                  {TABS.find((t) => t.id === e.tab).label}
                </button>{" "}
                {e.text}
              </li>
            ))}
          </ul>
        </div>
      )}
      {warnings.length > 0 && (
        <div className="card sys-warnings" role="status">
          <strong>Atenção (não impede de salvar):</strong>
          <ul>
            {warnings.map((w, i) => (
              <li key={i}>
                <button type="button" className="sys-error-link" onClick={() => setTab(w.tab)}>
                  {TABS.find((t) => t.id === w.tab).label}
                </button>{" "}
                {w.text}
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="segmented sys-tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>
      <div className="sys-layout">
        <div className="sys-form">
          {tab === "basico" && (
            <>
              <section>
                <h2>Identidade</h2>
                <div className="sys-fields">
                  <Text label="Nome" value={draft.name} onChange={(name) => set({ name })} />
                  <Text
                    label="Descrição (opcional)"
                    maxLength={200}
                    value={draft.description}
                    onChange={(description) => set({ description })}
                  />
                  <Field label="Cor principal" className="sys-narrow">
                    <input type="color" value={draft.accent} onChange={(e) => set({ accent: e.target.value })} />
                  </Field>
                  <Field label="Segunda cor" className="sys-narrow">
                    <input type="color" value={draft.accent2} onChange={(e) => set({ accent2: e.target.value })} />
                  </Field>
                </div>
              </section>

              <section>
                <h2>Testes</h2>
                <div className="sys-fields">
                  <Text label="Dado dos testes" placeholder="1d20" maxLength={6} value={draft.test} onChange={(test) => set({ test })} />
                  <Field label="Para ter sucesso">
                    <select
                      className="input-login"
                      value={draft.rollUnder ? "under" : "over"}
                      onChange={(e) => set({ rollUnder: e.target.value === "under" })}
                    >
                      <option value="over">Somar e tirar alto</option>
                      <option value="under">Tirar o valor ou menos</option>
                    </select>
                  </Field>
                  <Text label="Iniciativa" placeholder="1d20" value={draft.initiative} onChange={(initiative) => set({ initiative })} />
                </div>
              </section>

              <section>
                <h2>Atributos</h2>
                <ItemList name="atributo" {...listProps("attributes")} addLabel="+ Atributo">
                  {(a, patch) => (
                    <>
                      <Text label="Sigla" placeholder="FOR" maxLength={14} value={a.label} onChange={(label) => patch({ label })} />
                      <Whole label="Começa em" className="sys-narrow" value={a.initial} onChange={(initial) => patch({ initial })} />
                      <Check label="Recebe pontos de nível" checked={a.core} onChange={(core) => patch({ core })} />
                    </>
                  )}
                </ItemList>
                <div className="sys-fields">
                  <Field label={draft.rollUnder ? "Valor usado no teste" : "Quanto o atributo soma na rolagem"}>
                    <select
                      className="input-login"
                      value={modifierKind}
                      onChange={(e) => set({ modifier: { value: "", d20: D20_MODIFIER, own: "VALOR / 2" }[e.target.value] })}
                    >
                      <option value="value">O próprio valor</option>
                      <option value="d20">(valor − 10) ÷ 2, como nos jogos d20</option>
                      <option value="own">Outra conta</option>
                    </select>
                  </Field>
                  {modifierKind === "own" && (
                    <Text label="Conta (use VALOR)" value={draft.modifier} onChange={(modifier) => set({ modifier: modifier || " " })} />
                  )}
                </div>
              </section>

              <section>
                <h2>Perícias</h2>
                <p className="muted">Opcional. Cada ficha guarda um número por perícia, que se junta ao atributo no teste.</p>
                <ItemList name="perícia" {...listProps("skills")} addLabel="+ Perícia">
                  {(k, patch) => (
                    <>
                      <Text label="Nome" placeholder="Furtividade" maxLength={40} value={k.label} onChange={(label) => patch({ label })} />
                      <Field label="Atributo">
                        <select
                          className="input-login"
                          value={k.attribute}
                          onChange={(e) => {
                            set({ attributes: keyed.attributes }); // fixa a chave de um atributo recém-criado
                            patch({ attribute: e.target.value });
                          }}
                        >
                          <option value="">Nenhum</option>
                          {keyed.attributes.map((a) => (
                            <option key={a.key} value={a.key}>
                              {a.label || "Sem sigla"}
                            </option>
                          ))}
                        </select>
                      </Field>
                    </>
                  )}
                </ItemList>
              </section>
            </>
          )}
          {tab === "ficha" && (
            <>
              <section>
                <h2>Barras</h2>
                <details className="sys-help">
                  <summary>Como escrever as contas</summary>
                  <p>
                    Use números, + − * / e parênteses, com NIVEL{siglas.length > 0 && ` e as siglas (${siglas.join(", ")})`}. O resultado é
                    arredondado para baixo.
                  </p>
                  <p>
                    mod({siglas[0] || "FOR"}) dá o quanto o atributo soma na rolagem. Também há min(A; B), max(A; B), piso(A) e teto(A).
                  </p>
                </details>
                <ItemList name="barra" {...listProps("resources")} addLabel="+ Barra" locked={(r) => r.key === "hp"}>
                  {(r, patch) => (
                    <>
                      <Text
                        label={r.key === "hp" ? "Nome (recebe o dano)" : "Nome"}
                        placeholder="Mana"
                        maxLength={24}
                        value={r.label}
                        onChange={(label) => patch({ label })}
                      />
                      <Text
                        label={r.key === "hp" && draft.levelUp.die ? "Máximo inicial" : "Máximo"}
                        placeholder="10 + NIVEL * 5"
                        maxLength={200}
                        value={r.max}
                        onChange={(max) => patch({ max })}
                      />
                      <Field label="Cor" className="sys-narrow">
                        <select className="input-login" value={r.color} onChange={(e) => patch({ color: e.target.value })}>
                          {BAR_COLORS.map((c) => (
                            <option key={c.value} value={c.value}>
                              {c.label}
                            </option>
                          ))}
                        </select>
                      </Field>
                      <Text
                        label="Recupera por turno"
                        placeholder="Nada"
                        maxLength={200}
                        value={r.regen}
                        onChange={(regen) => patch({ regen })}
                      />
                      <Check label="Volta ao descansar" checked={r.rest} onChange={(rest) => patch({ rest })} />
                      <Check label="Jogador pode mudar o máximo" checked={r.editable} onChange={(editable) => patch({ editable })} />
                      {r.key !== "hp" && <Check label="Trava ao zerar (overheat)" checked={r.lock.on} onChange={(on) => patch({ lock: { ...r.lock, on } })} />}
                    </>
                  )}
                </ItemList>
              </section>

              <section>
                <h2>Valores calculados</h2>
                <p className="muted">Defesa, deslocamento, carga: o app faz a conta e mostra na ficha.</p>
                <ItemList name="valor" {...listProps("derived")} addLabel="+ Valor">
                  {(d, patch) => (
                    <>
                      <Text label="Nome" placeholder="Defesa" value={d.label} onChange={(label) => patch({ label })} />
                      <Text
                        label="Conta"
                        placeholder={`10 + ${siglas[0] || "NIVEL"}`}
                        maxLength={200}
                        value={d.formula}
                        onChange={(formula) => patch({ formula })}
                      />
                      <Check label="Jogador pode somar um ajuste" checked={d.adjust} onChange={(adjust) => patch({ adjust })} />
                    </>
                  )}
                </ItemList>
              </section>

              <section>
                <h2>Tipos de habilidade</h2>
                <ItemList name="tipo" {...listProps("abilityTypes")} addLabel="+ Tipo" locked={() => draft.abilityTypes.length === 1}>
                  {(t, patch) => (
                    <>
                      <Text label="Nome" placeholder="Magias" maxLength={24} value={t.label} onChange={(label) => patch({ label })} />
                      <Field label="Gasta">
                        <select
                          className="input-login"
                          value={t.resource}
                          onChange={(e) => {
                            set({ resources: keyed.resources }); // fixa a chave de uma barra recém-criada
                            patch({ resource: e.target.value });
                          }}
                        >
                          <option value="">Nada</option>
                          {keyed.resources.map((r) => (
                            <option key={r.key} value={r.key}>
                              {r.label || "Barra sem nome"}
                            </option>
                          ))}
                        </select>
                      </Field>
                      <Text
                        label="Campos, separados por vírgula (opcional)"
                        placeholder="Fogo, Água, Ar"
                        maxLength={400}
                        value={t.fields}
                        onChange={(fields) => patch({ fields })}
                      />
                    </>
                  )}
                </ItemList>
                {draft.abilityTypes.some((t) => t.fields.trim()) && (
                  <div className="sys-fields">
                    <Text
                      label="Desconto no campo que o personagem domina, em % (pode usar NIVEL)"
                      maxLength={200}
                      value={draft.fieldDiscount}
                      onChange={(fieldDiscount) => set({ fieldDiscount })}
                    />
                  </div>
                )}
              </section>

              <section>
                <h2>Dados do personagem</h2>
                <p className="muted">Campos de texto da aba Info.</p>
                <ItemList name="campo" {...listProps("infoFields")} addLabel="+ Campo">
                  {(x, patch) => (
                    <>
                      <Text label="Nome" placeholder="Clã" maxLength={40} value={x.label} onChange={(label) => patch({ label })} />
                      <Text label="Exemplo (opcional)" value={x.placeholder} onChange={(placeholder) => patch({ placeholder })} />
                    </>
                  )}
                </ItemList>
              </section>

              <section>
                <h2>Moedas</h2>
                <ItemList name="moeda" {...listProps("coins")} addLabel="+ Moeda">
                  {(x, patch) => (
                    <Text label="Nome" placeholder="Créditos" maxLength={40} value={x.label} onChange={(label) => patch({ label })} />
                  )}
                </ItemList>
              </section>

              <section>
                <h2>Espaços de equipamento</h2>
                <ItemList name="espaço" {...listProps("equipmentSlots")} addLabel="+ Espaço">
                  {(x, patch) => (
                    <Text label="Nome" placeholder="Cabeça" maxLength={40} value={x.label} onChange={(label) => patch({ label })} />
                  )}
                </ItemList>
              </section>
            </>
          )}
          {tab === "jogo" && (
            <>
              <section>
                <h2>Subir de nível</h2>
                <div className="sys-fields">
                  <Whole label="Nível de uma ficha nova" min={1} value={draft.startLevel} onChange={(startLevel) => set({ startLevel })} />
                  <Whole
                    label="Pontos de atributo por nível"
                    min={0}
                    value={draft.levelUp.points}
                    onChange={(points) => setLevelUp({ points })}
                  />
                  <Field label="Vida por nível">
                    <select className="input-login" value={draft.levelUp.die} onChange={(e) => setLevelUp({ die: Number(e.target.value) })}>
                      <option value={0}>Segue a conta da barra</option>
                      {HP_DICE.map((n) => (
                        <option key={n} value={n}>
                          Rola 1d{n}
                        </option>
                      ))}
                    </select>
                  </Field>
                  {draft.levelUp.die > 0 && (
                    <Field label="Mais um dado por ponto ganho em">
                      <select
                        className="input-login"
                        value={draft.levelUp.hpAttribute}
                        onChange={(e) => {
                          set({ attributes: keyed.attributes });
                          setLevelUp({ hpAttribute: e.target.value });
                        }}
                      >
                        <option value="">Nenhum</option>
                        {keyed.attributes
                          .filter((a) => a.core)
                          .map((a) => (
                            <option key={a.key} value={a.key}>
                              {a.label}
                            </option>
                          ))}
                      </select>
                    </Field>
                  )}
                  <Check label="+1 automático no atributo inicial" checked={draft.levelUp.auto} onChange={(auto) => setLevelUp({ auto })} />
                </div>
              </section>

              <section>
                <h2>Pontos de sorte</h2>
                <p className="muted">
                  O jogador ganha um ponto no descanso longo, se já estiver bem, e gasta para ter vantagem. Sem nome, não existem.
                </p>
                <div className="sys-fields">
                  <Text
                    label="Nome do ponto"
                    placeholder="Inspiração"
                    maxLength={24}
                    value={draft.focus.inspiration}
                    onChange={(inspiration) => setFocus({ inspiration })}
                  />
                  {draft.focus.inspiration.trim() && (
                    <>
                      <Whole label="Máximo" className="sys-narrow" min={1} value={draft.focus.max} onChange={(max) => setFocus({ max })} />
                      <Text
                        label="Trocar o máximo por resultado garantido (nome)"
                        placeholder="Não existe"
                        maxLength={24}
                        value={draft.focus.certainty}
                        onChange={(certainty) => setFocus({ certainty })}
                      />
                    </>
                  )}
                  {draft.focus.certainty.trim() && (
                    <Whole
                      label="Dado cai em"
                      className="sys-narrow"
                      min={1}
                      value={draft.focus.certaintyValue}
                      onChange={(certaintyValue) => setFocus({ certaintyValue })}
                    />
                  )}
                </div>
              </section>

              <section>
                <h2>Resultados especiais</h2>
                <p className="muted">O texto aparece quando o dado do teste cai nesse número.</p>
                <ItemList name="resultado" {...listProps("criticals")} addLabel="+ Resultado">
                  {(c, patch) => (
                    <>
                      <Whole label="Número" className="sys-narrow" min={1} value={c.value} onChange={(value) => patch({ value })} />
                      <Text label="Título" placeholder="Acerto crítico" value={c.title} onChange={(title) => patch({ title })} />
                      <Text label="O que acontece" maxLength={200} value={c.detail} onChange={(detail) => patch({ detail })} />
                    </>
                  )}
                </ItemList>
              </section>

              <section>
                <h2>Regra do múltiplo</h2>
                <p className="muted">
                  Avisa quando o total do teste é múltiplo de um número, como o Air Break do Cataclysm. Sem nome, não existe.
                </p>
                <div className="sys-fields">
                  <Text label="Nome da regra" maxLength={30} value={draft.special.name} onChange={(name) => setSpecial({ name })} />
                  {draft.special.name.trim() && (
                    <>
                      <Whole
                        label="Múltiplo de"
                        className="sys-narrow"
                        min={2}
                        value={draft.special.multiple}
                        onChange={(multiple) => setSpecial({ multiple })}
                      />
                      <Text
                        label="O que acontece"
                        maxLength={200}
                        value={draft.special.detail}
                        onChange={(detail) => setSpecial({ detail })}
                      />
                      <Check
                        label="O mestre pode recuperar metade das barras"
                        checked={draft.special.recover}
                        onChange={(recover) => setSpecial({ recover })}
                      />
                    </>
                  )}
                </div>
              </section>

              <section>
                <h2>Condições</h2>
                <p className="muted">As que o mestre marca no token. Sem nenhuma aqui, o app usa a lista comum (caído, envenenado…).</p>
                <ItemList name="condição" {...listProps("conditions")} addLabel="+ Condição">
                  {(c, patch) => (
                    <>
                      <Text
                        label="Emoji"
                        className="sys-narrow"
                        maxLength={8}
                        placeholder="🔥"
                        value={c.icon}
                        onChange={(icon) => patch({ icon })}
                      />
                      <Text label="Nome" maxLength={30} placeholder="Queimando" value={c.label} onChange={(label) => patch({ label })} />
                    </>
                  )}
                </ItemList>
              </section>
            </>
          )}
          {tab === "textos" && (
            <>
              <section>
                <h2>Página de regras</h2>
                <ItemList name="seção" {...listProps("rules")} addLabel="+ Seção">
                  {(r, patch) => (
                    <>
                      <Text
                        label="Título"
                        className="sys-wide"
                        placeholder="Testes"
                        value={r.title}
                        onChange={(title) => patch({ title })}
                      />
                      <Field label="Texto" className="sys-wide">
                        <AutoTextarea
                          className="input-login"
                          rows={4}
                          maxLength={10000}
                          value={r.text}
                          onChange={(e) => patch({ text: e.target.value })}
                        />
                      </Field>
                    </>
                  )}
                </ItemList>
              </section>

              <section>
                <h2>Termos em destaque</h2>
                <div className="sys-fields">
                  <Field label="Palavras realçadas nas regras, separadas por vírgula" className="sys-wide">
                    <AutoTextarea
                      className="input-login"
                      rows={2}
                      maxLength={3000}
                      value={draft.terms}
                      onChange={(e) => set({ terms: e.target.value })}
                    />
                  </Field>
                </div>
              </section>

              <section>
                <h2>Página de lore</h2>
                <p className="muted">Todos os jogadores podem ler. Sem nenhuma seção, a página não aparece no menu.</p>
                <ItemList name="seção" {...listProps("lore")} addLabel="+ Seção">
                  {(r, patch) => (
                    <>
                      <Text
                        label="Título"
                        className="sys-wide"
                        placeholder="O mundo"
                        value={r.title}
                        onChange={(title) => patch({ title })}
                      />
                      <Field label="Texto" className="sys-wide">
                        <AutoTextarea
                          className="input-login"
                          rows={4}
                          maxLength={10000}
                          value={r.text}
                          onChange={(e) => patch({ text: e.target.value })}
                        />
                      </Field>
                    </>
                  )}
                </ItemList>
              </section>
            </>
          )}
        </div>
        <Preview draft={draft} />
      </div>
      <div className="sys-save">
        <span className="muted" role="status">
          {dirty ? "Há mudanças não salvas" : "Tudo salvo"}
        </span>
        <button type="button" className={system.id === systemId ? "btn-primary" : "btn-outline"} disabled={busy || !dirty} onClick={onSave}>
          Salvar
        </button>
        {system.id !== systemId && (
          <button type="button" className="btn-primary" disabled={busy} onClick={saveAndUse}>
            Salvar e usar
          </button>
        )}
      </div>
    </main>
  );
}
