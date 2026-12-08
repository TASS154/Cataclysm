import React, { useEffect, useRef, useState } from "react";

const SIZE = 256;
const MAX_UNDO = 25;
const COLORS = ["#ffffff", "#111318", "#e23b3b", "#f59e0b", "#facc15", "#22c55e", "#22b8cf", "#3b82f6", "#a855f7", "#ec4899"];
const STAMPS = ["💀", "🔥", "⭐", "❤️", "⚡", "🌙", "🐉", "👁️", "🌹", "👑", "🍀", "🕷️"];
const BRUSHES = [
  { size: 5, label: "Fino" },
  { size: 12, label: "Médio" },
  { size: 26, label: "Grosso" },
];

/**
 * Desenho de uma face. `outline` é o contorno do dado (pontos de -1 a 1, y para cima).
 * `corners`: o número fica nos cantos (d4), e não no meio.
 * `value` é a imagem inicial; `onChange` recebe a nova a cada traço, ou "" se ficar vazia.
 */
export default function DrawPad({ value, outline, corners, color: dieColor, background, onChange }) {
  const canvasRef = useRef(null);
  const undoRef = useRef([]);
  const strokeRef = useRef(null);
  const [tool, setTool] = useState("pen"); // "pen" | "eraser" | um carimbo
  const [color, setColor] = useState(COLORS[0]);
  const [brush, setBrush] = useState(BRUSHES[1].size);
  const [canUndo, setCanUndo] = useState(false);
  const [initial] = useState(value);

  const context = () => canvasRef.current.getContext("2d", { willReadFrequently: true });

  useEffect(() => {
    if (!initial) return;
    const img = new Image();
    let active = true;
    img.onload = () => active && context().drawImage(img, 0, 0, SIZE, SIZE);
    img.src = initial;
    return () => {
      active = false;
    };
  }, [initial]);

  const emit = () => {
    const { data } = context().getImageData(0, 0, SIZE, SIZE);
    let empty = true;
    for (let i = 3; i < data.length && empty; i += 4) empty = data[i] === 0;
    onChange(empty ? "" : canvasRef.current.toDataURL("image/png"));
  };

  const remember = () => {
    undoRef.current = [...undoRef.current, context().getImageData(0, 0, SIZE, SIZE)].slice(-MAX_UNDO);
    setCanUndo(true);
  };

  const at = (e) => {
    const box = canvasRef.current.getBoundingClientRect();
    return [((e.clientX - box.left) / box.width) * SIZE, ((e.clientY - box.top) / box.height) * SIZE];
  };

  const line = (from, to) => {
    const ctx = context();
    ctx.globalCompositeOperation = tool === "eraser" ? "destination-out" : "source-over";
    ctx.strokeStyle = color;
    ctx.lineWidth = brush;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(...from);
    ctx.lineTo(...to);
    ctx.stroke();
    ctx.globalCompositeOperation = "source-over";
  };

  const start = (e) => {
    if (e.button > 0 || strokeRef.current) return;
    e.preventDefault();
    remember();
    const point = at(e);
    if (tool !== "pen" && tool !== "eraser") {
      const ctx = context();
      ctx.font = `${brush * 2 + 34}px sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(tool, ...point);
      emit();
      return;
    }
    canvasRef.current.setPointerCapture(e.pointerId);
    strokeRef.current = point;
    line(point, point);
  };
  const move = (e) => {
    if (!strokeRef.current) return;
    const point = at(e);
    line(strokeRef.current, point);
    strokeRef.current = point;
  };
  const end = () => {
    if (!strokeRef.current) return;
    strokeRef.current = null;
    emit();
  };

  const undo = () => {
    const last = undoRef.current.pop();
    if (last) context().putImageData(last, 0, 0);
    setCanUndo(undoRef.current.length > 0);
    emit();
  };
  const clear = () => {
    remember();
    context().clearRect(0, 0, SIZE, SIZE);
    emit();
  };

  return (
    <div className="draw">
      <div className="draw-pad" style={{ backgroundColor: dieColor, backgroundImage: background ? `url(${background})` : undefined }}>
        <canvas
          ref={canvasRef}
          width={SIZE}
          height={SIZE}
          role="img"
          aria-label="Área de desenho da face do dado"
          onPointerDown={start}
          onPointerMove={move}
          onPointerUp={end}
          onPointerCancel={end}
        />
        {/* O que fica fora do contorno não aparece no dado. */}
        <svg viewBox="-1 -1 2 2" aria-hidden="true">
          <path className="draw-outside" fillRule="evenodd" d={`M-1 -1H1V1H-1Z M${outline.map(([x, y]) => `${x} ${-y}`).join("L")}Z`} />
          {(corners ? outline : [[0, 0]]).map(([x, y]) => (
            <circle key={`${x},${y}`} className="draw-number" cx={x / 2} cy={-y / 2} r={corners ? 0.17 : 0.3} />
          ))}
        </svg>
      </div>
      <div className="draw-tools">
        <div className="segmented" role="group" aria-label="Ferramenta">
          <button type="button" aria-pressed={tool === "pen"} onClick={() => setTool("pen")}>
            Lápis
          </button>
          <button type="button" aria-pressed={tool === "eraser"} onClick={() => setTool("eraser")}>
            Borracha
          </button>
        </div>
        <div className="segmented" role="group" aria-label="Tamanho">
          {BRUSHES.map((b) => (
            <button key={b.size} type="button" aria-pressed={brush === b.size} onClick={() => setBrush(b.size)}>
              {b.label}
            </button>
          ))}
        </div>
        <div className="draw-colors" role="group" aria-label="Cor do lápis">
          {COLORS.map((c) => (
            <button
              key={c}
              type="button"
              style={{ background: c }}
              aria-label={`Cor ${c}`}
              aria-pressed={color === c}
              onClick={() => {
                setColor(c);
                setTool("pen");
              }}
            />
          ))}
          <input type="color" className="input-color" aria-label="Outra cor" value={color} onChange={(e) => setColor(e.target.value)} />
        </div>
        <div className="draw-stamps" role="group" aria-label="Carimbos">
          {STAMPS.map((s) => (
            <button key={s} type="button" aria-label={`Carimbo ${s}`} aria-pressed={tool === s} onClick={() => setTool(s)}>
              {s}
            </button>
          ))}
        </div>
        <div className="draw-actions">
          <button type="button" className="btn-outline" disabled={!canUndo} onClick={undo}>
            Desfazer
          </button>
          <button type="button" className="btn-outline" onClick={clear}>
            Limpar
          </button>
        </div>
      </div>
    </div>
  );
}
