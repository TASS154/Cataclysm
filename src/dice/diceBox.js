/** Mesa 3D: joga os dados por cima da página. Carregado só quando o modo 3D está ligado. */
import {
  AmbientLight,
  BufferGeometry,
  CanvasTexture,
  Color,
  DirectionalLight,
  Float32BufferAttribute,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Quaternion,
  SRGBColorSpace,
  Scene,
  ShadowMaterial,
  Vector3,
  WebGLRenderer,
} from "three";
import { FPS, throwDice } from "./physics";
import { auraAt, dieTone } from "./rollFx";
import { cross, dot, getSolid, scale, sub, unit } from "./solids";
import "./dice3d.css";

const TABLE = 6.5; // metade do menor lado da tela, em unidades (um dado tem cerca de 2)
const HOLD_MS = 1300;
const FADE_MS = 350;
const FOV = 28;

let stage = null;
let current = null;

function getStage() {
  if (stage) return stage;
  const canvas = document.createElement("canvas");
  canvas.className = "dice-canvas";
  canvas.setAttribute("aria-hidden", "true");
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.shadowMap.enabled = true;
  const scene = new Scene();
  const camera = new PerspectiveCamera(FOV, 1, 1, 200);
  scene.add(new AmbientLight(0xffffff, 1.5));
  const light = new DirectionalLight(0xffffff, 2.6);
  light.position.set(-7, 22, -6);
  light.castShadow = true;
  light.shadow.mapSize.set(1024, 1024);
  light.shadow.radius = 5;
  Object.assign(light.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, far: 60 });
  scene.add(light);
  const floor = new Mesh(new PlaneGeometry(80, 80), new ShadowMaterial({ opacity: 0.35 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  canvas.addEventListener("webglcontextlost", () => {
    // A próxima rolagem monta tudo de novo.
    canvas.remove();
    stage = null;
  });
  document.body.append(canvas);
  stage = { canvas, renderer, scene, camera };
  return stage;
}

/** Ajusta a câmera à tela e devolve o tamanho da mesa visível. */
function fitTable() {
  const { renderer, camera } = getStage();
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(w, h, false);
  const halfH = w < h ? (TABLE * 0.8 * h) / w : TABLE;
  const distance = halfH / Math.tan((FOV * Math.PI) / 360);
  camera.aspect = w / h;
  camera.position.set(0, distance, distance * 0.12);
  camera.lookAt(0, 0, 0);
  camera.updateProjectionMatrix();
  return { halfW: Math.min((halfH * w) / h, 10) - 0.4, halfH: Math.min(halfH, 8) - 0.6 };
}

const fontSize = (text, size) => (text.length > 1 ? size * 0.82 : size);

function drawNumber(ctx, text, x, y, size, angle = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.font = `800 ${fontSize(text, size)}px Inter, "Segoe UI", sans-serif`;
  ctx.fillText(text, 0, 0);
  if (text === "6" || text === "9") ctx.fillRect(-size * 0.25, size * 0.44, size * 0.5, size * 0.08);
  ctx.restore();
}

/** Malha de um dado com os números desenhados. `labels` segue a ordem de solid.values. */
function buildDie(solid, labels, color) {
  const cols = Math.ceil(Math.sqrt(solid.faces.length));
  const cell = 160;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = cols * cell;
  const ctx = canvas.getContext("2d");
  const ink = new Color(color);
  const dark = 0.2126 * ink.r + 0.7152 * ink.g + 0.0722 * ink.b < 0.3;
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  const positions = [];
  const normals = [];
  const uvs = [];
  solid.faces.forEach((face, f) => {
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
    const cx = ((f % cols) + 0.5) * cell;
    const cy = (Math.floor(f / cols) + 0.5) * cell;
    const pixels = flat.map(([x, y]) => [cx + (x / reach) * cell * 0.49, cy - (y / reach) * cell * 0.49]);

    ctx.strokeStyle = dark ? "rgba(255,255,255,0.4)" : "rgba(0,0,0,0.3)";
    ctx.lineWidth = 5;
    ctx.beginPath();
    pixels.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = dark ? "#ffffff" : "#10131c";
    if (solid.sides === 4) {
      pixels.forEach(([x, y], i) => {
        const angle = Math.atan2(x - cx, cy - y);
        drawNumber(ctx, labels[face.indices[i]], cx + (x - cx) * 0.5, cy + (y - cy) * 0.5, cell * 0.22, angle);
      });
    } else {
      const inner = Math.min(
        ...pixels.map(([x, y], i) => {
          const [nx, ny] = pixels[(i + 1) % pixels.length];
          return Math.abs((nx - x) * (y - cy) - (x - cx) * (ny - y)) / Math.hypot(nx - x, ny - y);
        })
      );
      drawNumber(ctx, labels[f], cx, cy, inner * 1.15);
    }

    for (let i = 1; i < points.length - 1; i++) {
      [0, i, i + 1].forEach((k) => {
        positions.push(...points[k]);
        normals.push(...face.normal);
        uvs.push(pixels[k][0] / canvas.width, 1 - pixels[k][1] / canvas.height);
      });
    }
  });

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(normals, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  const mesh = new Mesh(geometry, new MeshStandardMaterial({ map, roughness: 0.42, metalness: 0.05 }));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function labelFor(value, role) {
  if (role === "tens") return `${value % 10}0`;
  return String(role === "units" ? value % 10 : value);
}

/**
 * Joga os dados de `sidesList` (o d100 vira dois d10) e devolve os valores já conhecidos
 * e `play(dice)`, que mostra o lançamento e termina quando eles param.
 * `forced`: valor garantido para o primeiro dado (Certeza).
 */
export function prepareThrow(sidesList, { forced } = {}) {
  const table = fitTable();
  const parts = sidesList.flatMap((sides, die) =>
    sides === 100
      ? [
          { die, sides: 10, role: "tens" },
          { die, sides: 10, role: "units" },
        ]
      : [{ die, sides, role: "" }]
  );
  const thrown = throwDice(parts.map((p) => p.sides), table);
  const accent = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() || "#8b6cf0";
  const second = getComputedStyle(document.documentElement).getPropertyValue("--accent-2").trim() || accent;

  const meshes = parts.map((part, i) => {
    const solid = getSolid(part.sides);
    const numbers = [...solid.values];
    if (forced && part.die === 0 && !part.role) {
      const other = numbers.indexOf(forced);
      [numbers[thrown.tops[i]], numbers[other]] = [numbers[other], numbers[thrown.tops[i]]];
      thrown.values[i] = forced;
    }
    return buildDie(
      solid,
      numbers.map((n) => labelFor(n, part.role)),
      part.role === "tens" ? second : accent
    );
  });

  const values = sidesList.map((sides, die) => {
    const mine = parts.map((p, i) => (p.die === die ? thrown.values[i] : null)).filter((v) => v !== null);
    return sides === 100 ? (mine[0] % 10) * 10 + (mine[1] % 10) || 100 : mine[0];
  });
  return { values, play: (dice) => play(meshes, parts, thrown.frames, dice) };
}

function play(meshes, parts, frames, dice) {
  current?.clear();
  const { canvas, renderer, scene, camera } = getStage();
  scene.add(...meshes);
  canvas.classList.remove("is-fading");
  canvas.classList.add("is-on");

  return new Promise((resolve) => {
    const a = new Quaternion();
    const b = new Quaternion();
    const from = new Vector3();
    const to = new Vector3();
    const duration = ((frames.length - 1) / FPS) * 1000;
    const start = performance.now();
    const timers = [];
    let raf = 0;
    let settled = false;

    const pose = (position) => {
      const i = Math.min(Math.floor(position), frames.length - 1);
      const next = frames[Math.min(i + 1, frames.length - 1)];
      const t = Math.min(1, position - i);
      meshes.forEach((mesh, k) => {
        const o = k * 7;
        mesh.position.lerpVectors(from.fromArray(frames[i], o), to.fromArray(next, o), t);
        mesh.quaternion.slerpQuaternions(a.fromArray(frames[i], o + 3), b.fromArray(next, o + 3), t);
      });
      renderer.render(scene, camera);
    };

    const onPointer = () => settle();
    const onKey = (e) => e.key === "Escape" && settle();

    const clear = () => {
      cancelAnimationFrame(raf);
      timers.forEach(clearTimeout);
      settle(false);
      scene.remove(...meshes);
      meshes.forEach((m) => {
        m.geometry.dispose();
        m.material.map.dispose();
        m.material.dispose();
      });
      canvas.classList.remove("is-on", "is-fading");
      if (current === session) current = null;
    };

    function settle(show = true) {
      if (settled) return;
      settled = true;
      cancelAnimationFrame(raf);
      window.removeEventListener("pointerdown", onPointer, true);
      window.removeEventListener("keydown", onKey);
      resolve();
      if (!show) return;
      meshes.forEach((mesh, k) => {
        const die = dice[parts[k].die];
        const tone = dieTone(die);
        if (die.dropped) mesh.material.color.set(0x555555);
        else if (tone === "max") mesh.material.emissive.set(0x0c7a4d);
        else if (tone === "min") mesh.material.emissive.set(0x8f1414);
      });
      pose(frames.length - 1);
      meshes.forEach((mesh, k) => {
        const tone = dieTone(dice[parts[k].die]);
        if (tone !== "high" && tone !== "low") return;
        const point = mesh.position.clone().project(camera);
        const edge = mesh.position.clone().add(new Vector3(1, 0, 0)).project(camera);
        const unitPx = ((edge.x - point.x) * window.innerWidth) / 2;
        auraAt(((point.x + 1) * window.innerWidth) / 2, ((1 - point.y) * window.innerHeight) / 2, unitPx * 3.6, tone);
      });
      timers.push(setTimeout(() => canvas.classList.add("is-fading"), HOLD_MS));
      timers.push(setTimeout(clear, HOLD_MS + FADE_MS));
    }

    const loop = (now) => {
      const elapsed = now - start;
      if (elapsed >= duration) return settle();
      pose(Math.max(0, (elapsed / 1000) * FPS));
      raf = requestAnimationFrame(loop);
    };

    const session = { clear };
    current = session;
    // Clicar em qualquer lugar pula a animação.
    window.addEventListener("pointerdown", onPointer, true);
    window.addEventListener("keydown", onKey);
    timers.push(setTimeout(settle, duration + 500)); // com a aba escondida não há quadros de animação
    raf = requestAnimationFrame(loop);
  });
}
