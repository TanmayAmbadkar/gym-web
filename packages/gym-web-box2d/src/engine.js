// Loads Box2D 2.3.10 (the exact source behind Python's box2d package) and wraps it in small classes.
let B = null;
let R = null;
let buf = null;
export const engine = () => B;
export const raster = () => R;
async function bytesOf(url, given, onProgress) {
  if (given) return given;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Box2D did not load (${res.status} for ${url})`);
  onProgress?.(0.5);
  return res.arrayBuffer();
}
let loading = null;
/** In Node pass { box2dBinary, rasterBinary }. */
export const ready = (o = {}) =>
  (loading ??= (async () => {
    const [b, r] = await Promise.all([
      bytesOf(new URL('./box2d.wasm', import.meta.url), o.box2dBinary, o.onProgress),
      bytesOf(
        new URL('./raster.wasm', import.meta.url), // literal, so bundlers find the files
        o.rasterBinary,
      ),
    ]);
    B = (await WebAssembly.instantiate(b)).instance.exports;
    R = (await WebAssembly.instantiate(r)).instance.exports;
  })().catch((e) => {
    loading = null;
    throw e;
  }));

/** Box2D's exchange buffer; the memory can move when it grows. */
const v = () =>
  buf?.buffer === B.memory.buffer && buf.length
    ? buf
    : (buf = new Float32Array(B.memory.buffer, B.buffer(), 64));

export class Body {
  constructor(world, dynamic, x, y, angle = 0) {
    this.world = world;
    this.ptr = B.bodyNew(world.ptr, +dynamic, x, y, angle);
    this.fixtures = 0;
  }
  /** vertices [[x, y], ...]; two make an edge */
  fixture(
    vertices,
    {
      density = 0,
      friction = 0.2,
      restitution = 0,
      category = 1,
      mask = 0xffff,
      sensor = false,
    } = {},
  ) {
    const b = v();
    vertices.forEach(([x, y], i) => {
      b[2 * i] = x;
      b[2 * i + 1] = y;
    });
    B.fixPolygon(
      this.ptr,
      vertices.length,
      density,
      friction,
      restitution,
      category,
      mask,
      +sensor,
    );
    this.fixtures++;
    return this;
  }
  box(hx, hy, { density = 0, friction = 0.2, restitution = 0, category = 1, mask = 0xffff } = {}) {
    B.fixBox(this.ptr, hx, hy, density, friction, restitution, category, mask);
    this.fixtures++;
    return this;
  }
  /** { x, y, angle, vx, vy, w, awake } */
  get state() {
    B.bodyState(this.ptr);
    const b = v();
    return { x: b[0], y: b[1], angle: b[2], vx: b[3], vy: b[4], w: b[5], awake: b[6] === 1 };
  }
  vector(x, y) {
    B.worldVector(this.ptr, x, y);
    const b = v();
    return [b[0], b[1]];
  }
  point(x, y) {
    B.worldPoint(this.ptr, x, y);
    const b = v();
    return [b[0], b[1]];
  }
  force(x, y) {
    B.applyForce(this.ptr, x, y);
  }
  torque(t) {
    B.applyTorque(this.ptr, t);
  }
  impulse(ix, iy, px, py) {
    B.applyImpulse(this.ptr, ix, iy, px, py);
  }
  /** Fixture k in world coordinates, newest first as pybox2d lists them */
  outline(k = 0) {
    const n = B.outline(this.ptr, k);
    const b = v();
    return Array.from({ length: n }, (_, i) => [b[2 * i], b[2 * i + 1]]);
  }
  destroy() {
    B.bodyDelete(this.world.ptr, this.ptr);
  }
}
export class Joint {
  constructor(world, a, b, [ax, ay], [bx, by], { lower, upper, torque, speed }) {
    this.ptr = B.revolute(
      world.ptr,
      a.ptr,
      b.ptr,
      ax,
      ay,
      bx,
      by,
      b.state.angle - a.state.angle,
      lower,
      upper,
      torque,
      speed,
    );
  }
  get angle() {
    return B.jointAngle(this.ptr);
  }
  get speed() {
    return B.jointSpeed(this.ptr);
  }
  set motorSpeed(s) {
    B.setMotorSpeed(this.ptr, s);
  }
  set maxMotorTorque(t) {
    B.setMaxMotorTorque(this.ptr, t);
  }
}
export class World {
  constructor(gx, gy) {
    this.ptr = B.worldNew(gx, gy);
  }
  body(dynamic, x = 0, y = 0, angle = 0) {
    return new Body(this, dynamic, x, y, angle);
  }
  joint(...a) {
    return new Joint(this, ...a);
  }
  /** Steps, then reports contacts in order: f(begins, pointer A, pointer B) */
  step(dt, velocity, position, f) {
    B.worldStep(this.ptr, dt, velocity, position);
    this.contacts(f);
  }
  contacts(f) {
    const n = B.eventCount();
    const e = new Int32Array(B.memory.buffer, B.events(), 3 * n).slice();
    if (f) for (let i = 0; i < n; i++) f(e[3 * i] === 1, e[3 * i + 1], e[3 * i + 2]);
  }
  /** Fraction of the way to the first ground hit, or 1 */
  ray(x1, y1, x2, y2) {
    return B.rayCast(this.ptr, x1, y1, x2, y2);
  }
  destroy() {
    B.worldDelete(this.ptr);
    this.ptr = 0;
  }
}
