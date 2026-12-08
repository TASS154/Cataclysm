/** Formato e pintura das faces, sem depender da parte 3D. */
import { cross, dot, scale, sub, unit } from "./solids";

/**
 * Contorno de uma face vista de frente, com o número em pé: pontos de -1 a 1, y para cima.
 * A ordem é a de face.indices.
 */
export function faceOutline(solid, face) {
  const points = face.indices.map((i) => solid.vertices[i]);
  // Para onde o número "aponta": uma aresta no d6, longe da ponta no d10, um vértice nos outros.
  let toward = points[0];
  if (solid.sides === 6) toward = scale([0, 1, 2].map((k) => points[0][k] + points[1][k]), 0.5);
  if (solid.sides === 10) {
    const tip = solid.vertices[face.indices.find((i) => i >= 10)];
    toward = sub(scale(face.center, 2), tip);
  }
  const along = sub(toward, face.center);
  const up = unit(sub(along, scale(face.normal, dot(along, face.normal))));
  const right = cross(up, face.normal);
  const flat = points.map((p) => [dot(sub(p, face.center), right), dot(sub(p, face.center), up)]);
  const reach = Math.max(...flat.map((p) => Math.hypot(...p)));
  return flat.map(([x, y]) => [x / reach, y / reach]);
}

const fontSize = (text, size) => (text.length > 1 ? size * 0.82 : size);

function drawNumber(ctx, text, x, y, size, { angle = 0, edge } = {}) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.font = `800 ${fontSize(text, size)}px Inter, "Segoe UI", sans-serif`;
  if (edge) {
    // Contorno para o número continuar legível em cima de desenho ou foto.
    ctx.strokeStyle = edge;
    ctx.lineJoin = "round";
    ctx.lineWidth = size * 0.2;
    ctx.strokeText(text, 0, 0);
  }
  ctx.fillText(text, 0, 0);
  if (text === "6" || text === "9") ctx.fillRect(-size * 0.25, size * 0.44, size * 0.5, size * 0.08);
  ctx.restore();
}

/** Claridade de uma cor #rrggbb, de 0 a 1. */
export function lightness(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function drawCover(ctx, img, x, y, size) {
  const k = size / Math.min(img.width, img.height);
  ctx.drawImage(img, x + (size - img.width * k) / 2, y + (size - img.height * k) / 2, img.width * k, img.height * k);
}

/**
 * Pinta as faces lado a lado num canvas quadrado.
 * `labels` segue a ordem de solid.values. `skin`: ver loadSkin; sem `ink`, o número usa a cor de maior contraste.
 * Devolve o contorno de cada face em pixels.
 */
export function paintFaces(canvas, solid, labels, skin) {
  const cols = Math.ceil(Math.sqrt(solid.faces.length));
  const drawing = skin.art?.[`d${solid.sides}`] || skin.art?.all;
  const decorated = !!(drawing || skin.background);
  const cell = !decorated ? 160 : cols > 4 ? 200 : 256;
  canvas.width = canvas.height = cols * cell;
  const ctx = canvas.getContext("2d");
  const dark = lightness(skin.color) < 0.3;
  const ink = skin.ink || (dark ? "#ffffff" : "#10131c");
  ctx.fillStyle = skin.color;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  return solid.faces.map((face, f) => {
    const cx = ((f % cols) + 0.5) * cell;
    const cy = (Math.floor(f / cols) + 0.5) * cell;
    const half = cell * 0.49;
    const pixels = faceOutline(solid, face).map(([x, y]) => [cx + x * half, cy - y * half]);
    const trace = () => {
      ctx.beginPath();
      pixels.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
    };
    if (decorated) {
      ctx.save();
      trace();
      ctx.clip();
      if (skin.background) drawCover(ctx, skin.background, cx - half, cy - half, half * 2);
      if (drawing) ctx.drawImage(drawing, cx - half, cy - half, half * 2, half * 2);
      ctx.restore();
    }
    ctx.strokeStyle = dark ? "rgba(255,255,255,0.4)" : "rgba(0,0,0,0.3)";
    ctx.lineWidth = cell / 32;
    trace();
    ctx.stroke();

    ctx.fillStyle = ink;
    const edge = decorated ? (lightness(ink) < 0.3 ? "rgba(255,255,255,0.85)" : "rgba(0,0,0,0.75)") : "";
    if (solid.sides === 4) {
      pixels.forEach(([x, y], i) => {
        const angle = Math.atan2(x - cx, cy - y);
        drawNumber(ctx, labels[face.indices[i]], cx + (x - cx) * 0.5, cy + (y - cy) * 0.5, cell * 0.22, { angle, edge });
      });
    } else {
      const inner = Math.min(
        ...pixels.map(([x, y], i) => {
          const [nx, ny] = pixels[(i + 1) % pixels.length];
          return Math.abs((nx - x) * (y - cy) - (x - cx) * (ny - y)) / Math.hypot(nx - x, ny - y);
        })
      );
      drawNumber(ctx, labels[f], cx, cy, inner * (decorated ? 0.95 : 1.15), { edge });
    }
    return pixels;
  });
}
