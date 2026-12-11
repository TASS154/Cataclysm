/**
 * Tela "Avançado" do editor de sistemas: o ambiente (blocos ligados, com o item escolhido ao lado)
 * e o JSON, com o manual para entregar a uma IA.
 */
import React, { useMemo, useRef, useState } from "react";
import { ITEMS, LIMITS, SUBLIST_LIMITS, withKeys } from "../systems/custom";
import { NODE, COLUMNS, jsonReport, systemGraph, systemJson } from "../systems/advanced";
import manual from "../../docs/MANUAL-SISTEMAS.md?raw";
import FormulaInput from "./FormulaInput";
import { confirmDialog, notifyError, toast } from "../ui/feedback";
import "./AdvancedEditor.css";

const LISTS = {
  choiceRules: { add: "+ Bônus por escolha", blank: {} },
  attributes: { add: "+ Atributo", blank: { label: "ATR", initial: 10 }, number: true },
  formulas: { add: "+ Fórmula", blank: { label: "CONTA", formula: "NIVEL" }, number: true },
  skills: { add: "+ Perícia", blank: { label: "Perícia" } },
  derived: { add: "+ Valor calculado", blank: { label: "Valor", formula: "10" } },
  resources: { add: "+ Barra", blank: { label: "Barra" } },
  rolls: { add: "+ Rolagem", blank: { label: "Rolagem", formula: "1d8" } },
};
const TARGETS = { atributo: "attributes", teste: "attributes", pericia: "skills", barraMax: "resources", calculado: "derived" };
const TARGET_LABELS = { atributo: "Atributo", teste: "Teste de atributo", pericia: "Perícia", barraMax: "Máximo de barra", calculado: "Valor calculado" };
const UNLOCKS = { valor: "Ao chegar a um valor", rodadas: "Depois de rodadas", turnos: "Depois de turnos", nivel: "Ao chegar a um nível", manual: "Só pelo mestre" };
const COLORS = { "bar-red": "Vermelha", "bar-blue": "Azul", "bar-orange": "Laranja", "bar-purple": "Roxa", "bar-yellow": "Amarela", "bar-cyan": "Ciano" };

function Input({ label, value, onChange, ...props }) {
  return (
    <label className="sys-field">
      <span>{label}</span>
      <input className="input-login" maxLength={80} value={value ?? ""} onChange={(e) => onChange(e.target.value)} {...props} />
    </label>
  );
}

function Select({ label, value, onChange, options }) {
  return (
    <label className="sys-field">
      <span>{label}</span>
      <select className="input-login" value={value ?? ""} onChange={(e) => onChange(e.target.value)}>
        {options.map(([v, text]) => (
          <option key={v} value={v}>
            {text}
          </option>
        ))}
      </select>
    </label>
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

/** Os campos do bloco escolhido. */
function Panel({ data, node, scope, patch }) {
  const item = data[node.list][node.index];
  const keyed = (list, first) => [["", first], ...data[list].map((x) => [x.key, x.label])];
  const formula = (label, field, extra = {}) => (
    <FormulaInput
      label={label}
      scope={scope}
      value={item[field]}
      round={item.round?.[field] ?? item.round}
      onChange={(v) => patch({ [field]: v })}
      onRound={(r) => patch({ round: typeof item.round === "object" ? { ...item.round, [field]: r } : r })}
      {...extra}
    />
  );

  if (node.list === "attributes") {
    return (
      <>
        <Input label="Sigla" value={item.label} onChange={(label) => patch({ label })} />
        <Input label="Começa em" type="number" value={item.initial} onChange={(v) => patch({ initial: v === "" ? "" : Number(v) })} />
        <Check label="Recebe pontos de nível" checked={item.core} onChange={(core) => patch({ core })} />
      </>
    );
  }
  if (node.list === "formulas") {
    return (
      <>
        <Input label="Sigla" value={item.label} onChange={(label) => patch({ label })} />
        {formula("Conta", "formula")}
      </>
    );
  }
  if (node.list === "skills") {
    return (
      <>
        <Input label="Nome" value={item.label} onChange={(label) => patch({ label })} />
        <Select label="Atributo" value={item.attribute} onChange={(attribute) => patch({ attribute })} options={keyed("attributes", "Nenhum")} />
      </>
    );
  }
  if (node.list === "derived") {
    return (
      <>
        <Input label="Nome" value={item.label} onChange={(label) => patch({ label })} />
        {formula("Conta", "formula")}
        <Check label="Jogador pode somar um ajuste" checked={item.adjust} onChange={(adjust) => patch({ adjust })} />
      </>
    );
  }
  if (node.list === "resources") {
    const lock = item.lock;
    const setLock = (change) => patch({ lock: { ...lock, ...change } });
    const lockFormula = (label, field, value, set, extra = {}) => (
      <FormulaInput
        label={label}
        scope={scope}
        extraNames={["MAX"]}
        value={value}
        round={lock.round[field]}
        onRound={(r) => setLock({ round: { ...lock.round, [field]: r } })}
        onChange={set}
        {...extra}
      />
    );
    return (
      <>
        <Input label="Nome" value={item.label} onChange={(label) => patch({ label })} />
        <Select label="Cor" value={item.color} onChange={(color) => patch({ color })} options={Object.entries(COLORS)} />
        {formula(item.levelGain.trim() ? "Máximo inicial" : "Máximo", "max")}
        {formula("Recupera por turno", "regen", { optional: true, placeholder: "Nada" })}
        {formula(item.key === "hp" ? "Vida por nível" : "Ganho por nível", "levelGain", { optional: true, dice: true })}
        <Check label="Volta ao descansar" checked={item.rest} onChange={(rest) => patch({ rest })} />
        <Check label="Jogador pode mudar o máximo" checked={item.editable} onChange={(editable) => patch({ editable })} />
        {item.key !== "hp" && <Check label="Trava ao zerar" checked={lock.on} onChange={(on) => setLock({ on })} />}
        {lock.on && item.key !== "hp" && (
          <div className="sys-sub">
            {lockFormula("Ao zerar, vai para", "onZero", lock.onZero, (onZero) => setLock({ onZero }), { optional: true, placeholder: "Fica em 0" })}
            <Select
              label="Destrava"
              value={lock.unlock.type}
              options={Object.entries(UNLOCKS)}
              onChange={(type) =>
                setLock({ unlock: { type, amount: { valor: "MAX / 2", rodadas: "3", turnos: "3", nivel: "NIVEL + 1", manual: "" }[type] } })
              }
            />
            {lock.unlock.type !== "manual" &&
              lockFormula("Quanto", "amount", lock.unlock.amount, (amount) => setLock({ unlock: { ...lock.unlock, amount } }))}
            <Check label="Regenera travada" checked={lock.regenWhileLocked} onChange={(regenWhileLocked) => setLock({ regenWhileLocked })} />
            <Check label="Descanso longo destrava" checked={lock.restUnlocks} onChange={(restUnlocks) => setLock({ restUnlocks })} />
          </div>
        )}
      </>
    );
  }
  if (node.list === "rolls") {
    const setTarget = (i, change) => patch({ targets: item.targets.map((t, n) => (n === i ? { ...t, ...change } : t)) });
    return (
      <>
        <Input label="Nome" value={item.label} onChange={(label) => patch({ label })} />
        {formula("Conta (pode rolar dados)", "formula", { dice: true })}
        {item.targets.map((t, i) => (
          <div className="sys-sub" key={i}>
            <Select label="Barra" value={t.bar} onChange={(bar) => setTarget(i, { bar })} options={keyed("resources", "Escolha")} />
            <Select label="Resultado" value={t.op} onChange={(op) => setTarget(i, { op })} options={[["somar", "Soma"], ["subtrair", "Tira"]]} />
            <button type="button" className="icon-btn" aria-label={`Remover barra ${i + 1}`} onClick={() => patch({ targets: item.targets.filter((_, n) => n !== i) })}>
              ×
            </button>
          </div>
        ))}
        <button
          type="button"
          className="btn-outline small"
          disabled={item.targets.length >= SUBLIST_LIMITS["rolls.targets"]}
          onClick={() => patch({ targets: [...item.targets, { bar: "hp", op: "somar" }] })}
        >
          + Barra
        </button>
      </>
    );
  }

  // Bônus por escolha.
  const options = data.infoFields.find((f) => f.key === item.field && f.type === "lista")?.options;
  const setBonus = (i, change) => patch({ bonuses: item.bonuses.map((b, n) => (n === i ? { ...b, ...change } : b)) });
  return (
    <>
      <Select label="Campo" value={item.field} onChange={(field) => patch({ field, value: "" })} options={keyed("infoFields", "Escolha o campo")} />
      {options?.length ? (
        <Select label="Valor" value={item.value} onChange={(value) => patch({ value })} options={[["", "Escolha"], ...options.map((o) => [o, o])]} />
      ) : (
        <Input label="Valor" value={item.value} onChange={(value) => patch({ value })} />
      )}
      {item.bonuses.map((b, i) => (
        <div className="sys-sub" key={i}>
          <Select label="Em" value={b.target} onChange={(target) => setBonus(i, { target, key: "" })} options={Object.entries(TARGET_LABELS)} />
          <Select label="Qual" value={b.key} onChange={(key) => setBonus(i, { key })} options={keyed(TARGETS[b.target], "Escolha")} />
          <FormulaInput
            label="Quanto soma"
            scope={scope}
            value={b.formula}
            round={b.round}
            onRound={(round) => setBonus(i, { round })}
            onChange={(value) => setBonus(i, { formula: value })}
          />
          <button type="button" className="icon-btn" aria-label={`Remover bônus ${i + 1}`} onClick={() => patch({ bonuses: item.bonuses.filter((_, n) => n !== i) })}>
            ×
          </button>
        </div>
      ))}
      <button
        type="button"
        className="btn-outline small"
        disabled={item.bonuses.length >= SUBLIST_LIMITS["choiceRules.bonuses"]}
        onClick={() => patch({ bonuses: [...item.bonuses, { target: "atributo", key: "", formula: "1", round: "baixo" }] })}
      >
        + Bônus
      </button>
    </>
  );
}

function Environment({ draft, setDraft, scope }) {
  const { data, nodes, edges, width, height } = useMemo(() => systemGraph(draft), [draft]);
  const [selected, setSelected] = useState(null);
  const node = nodes.find((n) => n.id === selected) || null;
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const touching = edges.filter((e) => e.from === selected || e.to === selected);
  const near = new Set(touching.flatMap((e) => [e.from, e.to]));
  const name = (id) => byId.get(id)?.label;

  // O grafo já vem com as chaves de todos os itens, e é nele que as mudanças são feitas.
  const patch = (change) =>
    setDraft({ ...data, [node.list]: data[node.list].map((x, i) => (i === node.index ? { ...x, ...change } : x)) });
  const add = (list) => {
    const base = LISTS[list].blank;
    let label = base.label;
    // Siglas não podem repetir nem ter número colado a "d".
    if (LISTS[list].number) for (let n = 2; data[list].some((x) => x.label === label); n++) label = `${base.label}_${n}`;
    const item = { ...structuredClone(ITEMS[list]), ...base, ...(label ? { label } : {}) };
    const next = withKeys({ ...data, [list]: [...data[list], item] });
    setDraft(next);
    setSelected(`${list}:${next[list][next[list].length - 1].key}`);
  };
  const remove = async () => {
    const ok = await confirmDialog(`Remover "${node.label}"?`, {
      message: "Contas que usam este nome passam a dar erro ao salvar.",
      confirmLabel: "Remover",
      danger: true,
    });
    if (!ok) return;
    setSelected(null);
    setDraft({ ...data, [node.list]: data[node.list].filter((_, i) => i !== node.index) });
  };

  return (
    <>
      <div className="adv-add">
        {Object.entries(LISTS).map(([list, { add: label }]) => (
          <button key={list} type="button" className="btn-outline small" disabled={data[list].length >= LIMITS[list]} onClick={() => add(list)}>
            {label}
          </button>
        ))}
      </div>
      <div className="adv-env">
        <div className="adv-canvas-scroll">
          <div className="adv-canvas" style={{ width, height }}>
            <svg width={width} height={height} aria-hidden="true">
              {edges.map((e) => {
                const a = byId.get(e.from);
                const b = byId.get(e.to);
                const forward = b.column > a.column;
                const same = b.column === a.column;
                const x1 = a.x + (forward || same ? NODE.width : 0);
                const x2 = b.x + (forward ? 0 : NODE.width);
                const y1 = a.y + NODE.height / 2;
                const y2 = b.y + NODE.height / 2;
                const bend = same ? 40 : (x2 - x1) / 2;
                const d = `M ${x1} ${y1} C ${x1 + bend} ${y1}, ${same ? x2 + bend : x2 - bend} ${y2}, ${x2} ${y2}`;
                const active = !selected || e.from === selected || e.to === selected;
                return <path key={`${e.from}>${e.to}>${e.kind}`} d={d} className={`adv-edge adv-${e.kind}${active ? "" : " adv-faded"}`} />;
              })}
            </svg>
            {COLUMNS.map((title, i) => (
              <h3 key={title} style={{ left: i * (NODE.width + NODE.gapX), width: NODE.width }}>
                {title}
              </h3>
            ))}
            {nodes.map((n) => (
              <button
                key={n.id}
                type="button"
                className={`adv-node${n.id === selected ? " adv-selected" : ""}${selected && n.id !== selected && !near.has(n.id) ? " adv-faded" : ""}`}
                style={{ left: n.x, top: n.y, width: NODE.width, height: NODE.height }}
                aria-pressed={n.id === selected}
                onClick={() => setSelected(n.id === selected ? null : n.id)}
              >
                <strong>{n.label}</strong>
                <small>{n.detail}</small>
              </button>
            ))}
          </div>
        </div>
        <aside className="adv-panel card">
          {node ? (
            <>
              <div className="adv-panel-head">
                <h2>{node.label}</h2>
                <button type="button" className="btn-outline small" disabled={node.id === "resources:hp"} onClick={remove}>
                  Remover
                </button>
              </div>
              <Panel data={data} node={node} scope={scope} patch={patch} />
              {touching.length > 0 && (
                <ul className="adv-links">
                  {touching.map((e) => (
                    <li key={`${e.from}>${e.to}>${e.kind}`}>
                      {name(e.from)} {{ usa: "é usado em", bonus: "dá bônus a", soma: "soma em", tira: "tira de" }[e.kind]} {name(e.to)}
                    </li>
                  ))}
                </ul>
              )}
            </>
          ) : (
            <p className="muted">Clique num bloco para ver o que ele afeta e mudar os valores. As mudanças valem depois de salvar.</p>
          )}
        </aside>
      </div>
    </>
  );
}

function Json({ draft, setDraft }) {
  const [text, setText] = useState(() => systemJson(draft));
  const [report, setReport] = useState(null);
  const [showManual, setShowManual] = useState(false);
  const fileRef = useRef(null);
  const changed = text !== systemJson(draft);

  const change = (value) => {
    setText(value);
    setReport(null);
  };
  const copy = async (value, done) => {
    try {
      await navigator.clipboard.writeText(value);
      toast(done, "success");
    } catch {
      notifyError("Não foi possível copiar. Selecione o texto e copie à mão.");
    }
  };
  const apply = async () => {
    const result = jsonReport(text, draft);
    setReport(result);
    if (result.error || result.errors.length) return;
    const notes = [...result.ignored, ...result.lost];
    if (notes.length) {
      const ok = await confirmDialog("Aplicar mesmo assim?", {
        message: notes.slice(0, 8).join("\n") + (notes.length > 8 ? `\n… e mais ${notes.length - 8}.` : ""),
        confirmLabel: "Aplicar",
      });
      if (!ok) return;
    }
    setDraft(result.data);
    setText(systemJson(result.data));
    toast("JSON aplicado. Falta salvar.", "success");
  };
  const openFile = async (file) => {
    if (file) change(await file.text());
  };

  return (
    <>
      <div className="adv-add">
        <button type="button" className="btn-outline small" onClick={() => copy(`${manual}\n\n## Sistema atual\n\n\`\`\`json\n${text}\n\`\`\`\n`, "Manual e sistema copiados.")}>
          Copiar manual + sistema para a IA
        </button>
        <button type="button" className="btn-outline small" onClick={() => copy(text, "JSON copiado.")}>
          Copiar JSON
        </button>
        <button type="button" className="btn-outline small" onClick={() => fileRef.current.click()}>
          Abrir arquivo
        </button>
        <button type="button" className="btn-outline small" aria-expanded={showManual} onClick={() => setShowManual((v) => !v)}>
          {showManual ? "Fechar manual" : "Ler o manual"}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(e) => {
            openFile(e.target.files[0]);
            e.target.value = "";
          }}
        />
      </div>
      {showManual && <pre className="adv-manual card">{manual}</pre>}
      <textarea className="input-login adv-json" spellCheck={false} aria-label="JSON do sistema" value={text} onChange={(e) => change(e.target.value)} />
      <div className="adv-add">
        <button type="button" disabled={!changed} onClick={apply}>
          Conferir e aplicar
        </button>
        <button type="button" className="btn-outline" disabled={!changed} onClick={() => change(systemJson(draft))}>
          Desfazer o texto
        </button>
      </div>
      {report?.error && (
        <div className="card sys-errors" role="alert">
          {report.error}
        </div>
      )}
      {report?.errors?.length > 0 && (
        <div className="card sys-errors" role="alert">
          <strong>Nada foi aplicado. Acerte antes:</strong>
          <ul>
            {report.errors.map((e, i) => (
              <li key={i}>{e.text}</li>
            ))}
          </ul>
        </div>
      )}
      {report && !report.error && (report.ignored.length > 0 || report.lost.length > 0) && (
        <div className="card sys-warnings" role="status">
          <strong>O que não entra como está escrito:</strong>
          <ul>
            {[...report.ignored, ...report.lost].map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

export default function AdvancedEditor({ draft, setDraft, scope }) {
  const [mode, setMode] = useState("ambiente");
  return (
    <div className="adv">
      <div className="segmented adv-modes" role="tablist">
        {[["ambiente", "Ambiente"], ["json", "JSON"]].map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={mode === id} onClick={() => setMode(id)}>
            {label}
          </button>
        ))}
      </div>
      {mode === "ambiente" ? <Environment draft={draft} setDraft={setDraft} scope={scope} /> : <Json draft={draft} setDraft={setDraft} />}
    </div>
  );
}
