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
import { getMaterial } from "./diceSets";
import { paintFaces } from "./faces";
import { FPS, throwDice } from "./physics";
import { auraAt, dieTone } from "./rollFx";
import { getSolid } from "./solids";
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

/** Malha de um dado com as faces pintadas. `labels` segue a ordem de solid.values. */
function buildDie(solid, labels, skin) {
  const canvas = document.createElement("canvas");
  const outlines = paintFaces(canvas, solid, labels, skin);
  const positions = [];
  const normals = [];
  const uvs = [];
  solid.faces.forEach((face, f) => {
    for (let i = 1; i < face.indices.length - 1; i++) {
      [0, i, i + 1].forEach((k) => {
        positions.push(...solid.vertices[face.indices[k]]);
        normals.push(...face.normal);
        uvs.push(outlines[f][k][0] / canvas.width, 1 - outlines[f][k][1] / canvas.height);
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
  const { roughness, metalness, opacity = 1, glow = 0 } = getMaterial(skin.material);
  const material = new MeshStandardMaterial({ map, roughness, metalness, opacity, transparent: opacity < 1 });
  if (glow) {
    material.emissive.set(0xffffff);
    material.emissiveMap = map;
    material.emissiveIntensity = glow;
  }
  const mesh = new Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function disposeDie(mesh) {
  mesh.geometry.dispose();
  mesh.material.map.dispose();
  mesh.material.dispose();
}

/** Acende o dado numa cor lisa, também nos que já brilham. */
function tint(material, color) {
  material.emissiveMap = null;
  material.emissiveIntensity = 1;
  material.emissive.set(color);
  material.needsUpdate = true;
}

function labelFor(value, role) {
  if (role === "tens") return `${value % 10}0`;
  return String(role === "units" ? value % 10 : value);
}

/** Face que o dado precisa mostrar para dar `value`. No d100, cada d10 mostra um algarismo. */
function wantedFace(value, role) {
  if (!value || !role) return value;
  return (role === "tens" ? Math.floor((value % 100) / 10) : value % 10) || 10;
}

const toHex = (color) => `#${new Color(color).getHexString()}`;

/**
 * Joga os dados de `sidesList` (o d100 vira dois d10) e devolve os valores já conhecidos
 * e `play(dice)`, que mostra o lançamento e termina quando eles param.
 * `wanted`: valores garantidos, na ordem dos dados (Certeza, ou a rolagem que outra pessoa já fez).
 * `skin`: aparência (ver loadSkin); sem ela, valem as cores do sistema.
 */
export function prepareThrow(sidesList, { wanted = [], skin } = {}) {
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
    const value = wantedFace(wanted[part.die], part.role);
    if (value) {
      const other = numbers.indexOf(value);
      [numbers[thrown.tops[i]], numbers[other]] = [numbers[other], numbers[thrown.tops[i]]];
      thrown.values[i] = value;
    }
    return buildDie(
      solid,
      numbers.map((n) => labelFor(n, part.role)),
      skin || { color: toHex(part.role === "tens" ? second : accent) }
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
      meshes.forEach(disposeDie);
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
        else if (tone === "max") tint(mesh.material, 0x0c7a4d);
        else if (tone === "min") tint(mesh.material, 0x8f1414);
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

/**
 * Um dado girando num canvas da página, para ver o conjunto antes de salvar.
 * Devolve { show(sides, skin), destroy() }.
 */
export function createPreview(canvas) {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
  const scene = new Scene();
  const camera = new PerspectiveCamera(FOV, canvas.clientWidth / canvas.clientHeight || 1, 1, 50);
  camera.position.set(0, 0, 5.6);
  scene.add(new AmbientLight(0xffffff, 1.5));
  const light = new DirectionalLight(0xffffff, 2.6);
  light.position.set(-3, 5, 7);
  scene.add(light);
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let mesh = null;
  let raf = 0;
  const loop = (now) => {
    if (mesh && !still) mesh.rotation.set(0.5 + Math.sin(now / 2600) * 0.5, now / 1700, 0);
    renderer.render(scene, camera);
    if (!still) raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
  return {
    show(sides, skin) {
      const old = mesh;
      const solid = getSolid(sides);
      mesh = buildDie(solid, solid.values.map(String), skin);
      mesh.rotation.set(0.5, 0.6, 0);
      if (old) {
        scene.remove(old);
        disposeDie(old);
      }
      scene.add(mesh);
      if (still) renderer.render(scene, camera);
    },
    destroy() {
      cancelAnimationFrame(raf);
      if (mesh) disposeDie(mesh);
      renderer.dispose();
      renderer.forceContextLoss(); // o navegador limita quantos 3D ficam abertos
    },
  };
}
