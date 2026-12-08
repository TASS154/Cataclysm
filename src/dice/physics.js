import { Body, ContactMaterial, ConvexPolyhedron, Material, Plane, Quaternion, SAPBroadphase, Vec3, World } from "cannon-es";
import { getSolid, readTop } from "./solids.js";

export const FPS = 60;
const SUBSTEPS = 2;
const MAX_SECONDS = 7;
const FLAT = 0.995;
const ATTEMPTS = 4;

/** Número em [0, 1) do gerador criptográfico do navegador. */
const random = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
const between = (a, b) => a + (b - a) * random();

/** Orientação sorteada por igual entre todas as possíveis: é o que torna o dado justo. */
function randomOrientation() {
  const [u, v, w] = [random(), random() * 2 * Math.PI, random() * 2 * Math.PI];
  const a = Math.sqrt(1 - u);
  const b = Math.sqrt(u);
  return new Quaternion(a * Math.sin(v), a * Math.cos(v), b * Math.sin(w), b * Math.cos(w));
}

function makeShape(solid) {
  const shape = new ConvexPolyhedron({
    vertices: solid.vertices.map((v) => new Vec3(...v)),
    faces: solid.faces.map((f) => [...f.indices]),
  });
  // O padrão usa a caixa em volta do dado, o que favoreceria alguns lados do d10.
  shape.calculateLocalInertia = (mass, target = new Vec3()) => {
    const i = 0.4 * mass * solid.radius ** 2 * 0.7;
    target.set(i, i, i);
    return target;
  };
  return shape;
}

function simulate(sidesList, halfW, halfH) {
  const world = new World({ gravity: new Vec3(0, -55, 0), allowSleep: false });
  world.broadphase = new SAPBroadphase(world);
  world.solver.iterations = 12;
  const diceMaterial = new Material("dice");
  const tableMaterial = new Material("table");
  world.addContactMaterial(new ContactMaterial(tableMaterial, diceMaterial, { friction: 0.25, restitution: 0.38 }));
  world.addContactMaterial(new ContactMaterial(diceMaterial, diceMaterial, { friction: 0.05, restitution: 0.4 }));

  const plane = (position, ...euler) => {
    const body = new Body({ type: Body.STATIC, shape: new Plane(), material: tableMaterial });
    body.position.set(...position);
    body.quaternion.setFromEuler(...euler);
    world.addBody(body);
  };
  plane([0, 0, 0], -Math.PI / 2, 0, 0);
  plane([-halfW, 0, 0], 0, Math.PI / 2, 0);
  plane([halfW, 0, 0], 0, -Math.PI / 2, 0);
  plane([0, 0, -halfH], 0, 0, 0);
  plane([0, 0, halfH], 0, Math.PI, 0);

  // Saem juntos de um canto, em fileiras, rumo ao centro da mesa.
  const side = random() < 0.5 ? -1 : 1;
  const perRow = Math.max(1, Math.min(4, Math.floor((2 * halfH - 2) / 2.5)));
  const bodies = sidesList.map((sides, i) => {
    const solid = getSolid(sides);
    const row = i % perRow;
    const layer = Math.floor(i / perRow);
    const body = new Body({ mass: 1, shape: makeShape(solid), material: diceMaterial, linearDamping: 0.12, angularDamping: 0.12 });
    body.position.set(
      side * (halfW - 1.5),
      3 + layer * 2.5,
      (row - (Math.min(perRow, sidesList.length) - 1) / 2) * 2.5 + between(-0.1, 0.1)
    );
    body.quaternion.copy(randomOrientation());
    body.velocity.set(-side * between(1.3, 2.1) * halfW, between(-4, 2), between(-5, 5));
    body.angularVelocity.set(between(-18, 18), between(-18, 18), between(-18, 18));
    world.addBody(body);
    return body;
  });

  const frames = [];
  let still = 0;
  for (let f = 0; f < MAX_SECONDS * FPS && still < 8; f++) {
    for (let s = 0; s < SUBSTEPS; s++) world.step(1 / (FPS * SUBSTEPS));
    const frame = new Float32Array(bodies.length * 7);
    let moving = false;
    bodies.forEach((b, i) => {
      frame.set([b.position.x, b.position.y, b.position.z, b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w], i * 7);
      if (b.velocity.lengthSquared() > 0.03 || b.angularVelocity.lengthSquared() > 0.03) moving = true;
    });
    frames.push(frame);
    still = moving ? 0 : still + 1;
  }

  const tops = bodies.map((b, i) => {
    const up = b.quaternion.inverse().vmult(new Vec3(0, 1, 0));
    return readTop(getSolid(sidesList[i]), [up.x, up.y, up.z]);
  });
  return { frames, tops };
}

/**
 * Joga os dados e devolve o movimento inteiro já calculado e o lado em que cada um parou.
 * Calcular antes de mostrar deixa a animação lisa e o resultado igual mesmo se a aba travar.
 */
export function throwDice(sidesList, { halfW, halfH }) {
  let result;
  for (let i = 0; i < ATTEMPTS; i++) {
    result = simulate(sidesList, halfW, halfH);
    // Dado torto, apoiado em outro: joga tudo de novo, como na mesa.
    if (result.tops.every((t) => t.flat > FLAT)) break;
  }
  return {
    frames: result.frames,
    tops: result.tops.map((t) => t.index),
    values: result.tops.map((t, i) => getSolid(sidesList[i]).values[t.index]),
  };
}
