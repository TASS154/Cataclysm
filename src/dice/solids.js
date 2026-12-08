/** Geometria dos dados em vetores simples [x, y, z], sem depender da parte gráfica. */

const PHI = (1 + Math.sqrt(5)) / 2;
const SIGNS = [-1, 1];

export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const unit = (a) => scale(a, 1 / Math.hypot(...a));
const centroid = (points) => scale(points.reduce((s, p) => [s[0] + p[0], s[1] + p[1], s[2] + p[2]]), 1 / points.length);

const cube = () => SIGNS.flatMap((x) => SIGNS.flatMap((y) => SIGNS.map((z) => [x, y, z])));
const cyclic = (a, b) =>
  SIGNS.flatMap((s) =>
    SIGNS.flatMap((t) => [
      [0, s * a, t * b],
      [s * a, t * b, 0],
      [t * b, 0, s * a],
    ])
  );

function trapezohedron() {
  const c = Math.cos(Math.PI / 5);
  const h = (1 - c) / (1 + c); // altura do zigue-zague que deixa as faces planas
  const belt = Array.from({ length: 10 }, (_, k) => [
    Math.cos((k * Math.PI) / 5),
    Math.sin((k * Math.PI) / 5),
    k % 2 ? -h : h,
  ]);
  return [...belt, [0, 0, 1], [0, 0, -1]];
}

const VERTICES = {
  4: () => [
    [1, 1, 1],
    [-1, -1, 1],
    [-1, 1, -1],
    [1, -1, -1],
  ],
  6: cube,
  8: () => [0, 1, 2].flatMap((axis) => SIGNS.map((s) => [0, 1, 2].map((i) => (i === axis ? s : 0)))),
  10: trapezohedron,
  12: () => [...cube(), ...cyclic(1 / PHI, PHI)],
  20: () => cyclic(1, PHI),
};
// Raio até o vértice, para os dados parecerem do mesmo conjunto.
const RADIUS = { 4: 1.15, 6: 1.1, 8: 1.05, 10: 1.1, 12: 1.1, 20: 1.15 };

/** Faces de um sólido convexo: cada uma com vértices em sentido anti-horário visto de fora. */
function findFaces(vertices) {
  const faces = [];
  const n = vertices.length;
  for (let a = 0; a < n; a++) {
    for (let b = a + 1; b < n; b++) {
      for (let c = b + 1; c < n; c++) {
        let normal = unit(cross(sub(vertices[b], vertices[a]), sub(vertices[c], vertices[a])));
        let d = dot(normal, vertices[a]);
        if (d < 0) {
          normal = scale(normal, -1);
          d = -d;
        }
        if (vertices.some((v) => dot(normal, v) > d + 1e-6)) continue;
        if (faces.some((f) => dot(f.normal, normal) > 1 - 1e-6)) continue;
        const on = vertices.map((_, i) => i).filter((i) => dot(normal, vertices[i]) > d - 1e-6);
        const center = centroid(on.map((i) => vertices[i]));
        const u = unit(sub(vertices[on[0]], center));
        const w = cross(normal, u);
        const angle = (i) => Math.atan2(dot(sub(vertices[i], center), w), dot(sub(vertices[i], center), u));
        faces.push({ normal, center, indices: on.sort((i, j) => angle(i) - angle(j)) });
      }
    }
  }
  return faces;
}

/** Numera as faces com opostas somando N + 1, como nos dados de verdade. */
function numberFaces(faces, sides) {
  const values = Array(faces.length).fill(0);
  let next = 1;
  faces.forEach((face, i) => {
    if (values[i]) return;
    const opposite = faces.findIndex((f) => dot(f.normal, face.normal) < -1 + 1e-6);
    // Alterna qual lado recebe o número alto, para eles não ficarem todos juntos.
    const high = next % 2 === 0;
    values[i] = high ? sides + 1 - next : next;
    values[opposite] = high ? next : sides + 1 - next;
    next++;
  });
  return values;
}

const cache = {};

/** @returns {{ sides, vertices, faces, values, radius }} No d4, `values` é por vértice; nos outros, por face. */
export function getSolid(sides) {
  if (!cache[sides]) {
    const raw = VERTICES[sides]();
    const radius = RADIUS[sides];
    const vertices = raw.map((v) => scale(v, radius / Math.max(...raw.map((p) => Math.hypot(...p)))));
    const faces = findFaces(vertices);
    cache[sides] = { sides, vertices, faces, radius, values: sides === 4 ? [1, 2, 3, 4] : numberFaces(faces, sides) };
  }
  return cache[sides];
}

/**
 * Índice em `values` do resultado de um dado parado, e o quanto ele está assentado (1 = perfeitamente plano).
 * `up` é o "para cima" do mundo visto do dado.
 */
export function readTop(solid, up) {
  let best = 0;
  let flat = -1;
  solid.faces.forEach((face, i) => {
    // O d4 não tem face em cima: lê-se a ponta, oposta à face apoiada.
    const d = dot(face.normal, up) * (solid.sides === 4 ? -1 : 1);
    if (d > flat) {
      flat = d;
      best = i;
    }
  });
  if (solid.sides !== 4) return { index: best, flat };
  return { index: solid.vertices.findIndex((_, i) => !solid.faces[best].indices.includes(i)), flat };
}
