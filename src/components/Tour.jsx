import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { auraAt, dieTone, flashScreen } from "../dice/rollFx";
import { chime } from "../ui/chime";
import "./Tour.css";

const GAP = 14;
const EDGE = 12;
const FIND_MS = 900; // espera o painel abrir antes de desistir do destaque

function runDemo(demo, button) {
  if (demo.sound) {
    chime(demo.sound);
    return;
  }
  const die = { value: demo.die, sides: 20 };
  const tone = dieTone(die);
  if (tone === "max" || tone === "min") flashScreen([die]);
  else {
    const r = button.getBoundingClientRect();
    auraAt(r.left + r.width / 2, r.top + r.height / 2, 150, tone);
  }
}

/** Parte visível do alvo, com uma folga. null se ele não estiver na tela. */
function visibleBox(el) {
  const r = el?.getBoundingClientRect();
  if (!r?.width || !r.height) return null;
  const left = Math.max(4, r.left - 6);
  const top = Math.max(4, r.top - 6);
  const width = Math.min(window.innerWidth - 4, r.right + 6) - left;
  const height = Math.min(window.innerHeight - 4, r.bottom + 6) - top;
  return width > 0 && height > 0 ? { left, top, width, height } : null;
}

/** Ao lado do alvo, abaixo ou acima: o primeiro lugar em que o cartão cabe. */
function placeCard(box, w, h) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const clamp = (v, size, total) => Math.max(EDGE, Math.min(v, total - size - EDGE));
  if (!box) return { left: (vw - w) / 2, top: Math.max(EDGE, (vh - h) / 2) };
  const right = box.left + box.width;
  const bottom = box.top + box.height;
  const x = clamp(box.left + box.width / 2 - w / 2, w, vw);
  const y = clamp(box.top + box.height / 2 - h / 2, h, vh);
  if (right + GAP + w + EDGE <= vw) return { left: right + GAP, top: y };
  if (box.left - GAP - w >= EDGE) return { left: box.left - GAP - w, top: y };
  if (bottom + GAP + h + EDGE <= vh) return { left: x, top: bottom + GAP };
  if (box.top - GAP - h >= EDGE) return { left: x, top: box.top - GAP - h };
  return { left: x, top: clamp(vh, h, vh) };
}

/** Tour de novidades sobre a tela principal. `tour` vem de useTour; `onShow(painel, visão)` abre o painel do passo. */
export default function Tour({ tour, onShow }) {
  const { steps, phase, index, go, finish, start, close } = tour;
  const invite = phase === "invite";
  const step = invite ? null : steps[index];
  const last = index === steps.length - 1;
  const cardRef = useRef(null);
  const titleRef = useRef(null);
  const showRef = useRef(onShow);
  showRef.current = onShow;
  const [place, setPlace] = useState(null); // { box, card }
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Enquanto o tour está aberto, o app atrás dele não recebe clique nem teclado.
  useEffect(() => {
    const root = document.getElementById("root");
    root.inert = true;
    return () => {
      root.inert = false;
    };
  }, []);

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close]);

  useEffect(() => {
    if (step?.panel) showRef.current(step.panel, step.view);
    if (step?.tab) document.querySelector(`[data-tour="tab-${step.tab}"]`)?.click();
    const since = Date.now();
    let scrolled = null;
    const update = () => {
      const el = step?.target ? document.querySelector(step.target) : null;
      if (el && el !== scrolled && el.getClientRects().length) {
        scrolled = el;
        el.scrollIntoView({ block: "center" });
      }
      const box = visibleBox(el);
      if (!box && step?.target && Date.now() - since < FIND_MS) return;
      const card = placeCard(box, cardRef.current.offsetWidth, cardRef.current.offsetHeight);
      const next = { box, card };
      setPlace((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
    };
    update();
    titleRef.current.focus({ preventScroll: true });
    // Painéis abrem com animação e listas carregam depois: confere a posição de tempos em tempos.
    const timer = setInterval(update, 150);
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      clearInterval(timer);
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [step]);

  const conclude = async () => {
    setSaving(true);
    setError("");
    try {
      await finish();
    } catch (err) {
      setError(`Não foi possível salvar (${err.message}). Tente de novo.`);
      setSaving(false);
    }
  };

  return createPortal(
    <div className="tour">
      <div className={`tour-spot ${place?.box ? "" : "tour-spot--none"}`} style={place?.box || undefined} />
      <div
        ref={cardRef}
        className="tour-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-title"
        aria-describedby="tour-text"
        style={place ? place.card : { visibility: "hidden" }}
      >
        {step && (
          <div className="tour-progress">
            <i style={{ width: `${((index + 1) / steps.length) * 100}%` }} />
          </div>
        )}
        <h2 id="tour-title" ref={titleRef} tabIndex={-1}>
          {step ? step.title : "Tem novidade por aqui"}
        </h2>
        <p id="tour-text">
          {step
            ? step.text
            : index > 0
              ? `Você parou no passo ${index + 1} de ${steps.length}. Quer continuar o tour?`
              : `Um tour de ${steps.length} passos curtos mostra o que mudou. Se sair no meio, ele continua de onde parou.`}
        </p>
        {step?.demos && (
          <div className="tour-demos">
            {step.demos.map((d) => (
              <button key={d.label} type="button" className="btn-outline small" onClick={(e) => runDemo(d, e.currentTarget)}>
                {d.label}
              </button>
            ))}
          </div>
        )}
        {error && (
          <p className="error-message" role="alert">
            {error}
          </p>
        )}
        <div className="tour-actions">
          {step && (
            <small>
              {index + 1} de {steps.length}
            </small>
          )}
          {!(step && last) && (
            <button type="button" className="link-btn" onClick={close}>
              {step ? "Sair" : "Agora não"}
            </button>
          )}
          {step && index > 0 && (
            <button type="button" className="btn-outline small" disabled={saving} onClick={() => go(index - 1)}>
              Voltar
            </button>
          )}
          {!step ? (
            <button type="button" className="btn-primary small" onClick={start}>
              {index > 0 ? "Continuar" : "Começar"}
            </button>
          ) : last ? (
            <button type="button" className="btn-primary small" disabled={saving} onClick={conclude}>
              {saving ? "Salvando…" : "Concluir"}
            </button>
          ) : (
            <button type="button" className="btn-primary small" onClick={() => go(index + 1)}>
              Próximo
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
