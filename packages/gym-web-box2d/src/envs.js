// gymnasium.envs.box2d, ported from Gymnasium 1.4.0 (Farama Foundation, MIT License): LunarLander, BipedalWalker, CarRacing.
import { World, engine, raster } from './engine.js';
import { WIDTH, KERN, PIXELS } from './digits.js';

const { sin, cos, tanh, atan2, sqrt, abs, sign, min, max, PI } = Math;
const f32 = Math.fround;
const FPS = 50;
const need = () => {
  if (!engine()) throw new Error('Call await init(id) before make(id).');
};

/** core is gym-web's toolkit, passed in so this file needs no import from it. */
export function defineEnvs({ Env, Box, Discrete, numpy: { clip } }) {
  const F = (a) => Float32Array.from(a);
  class PhysicsEnv extends Env {
    metadata = { render_modes: ['human', 'rgb_array'], render_fps: FPS };
    dt = 1 / FPS;
    close() {
      if (this.world) {
        this.world.destroy();
        this.world = null;
      }
    }
  }
  /* Drawing for the first two: world units, y up */
  const shape = (g, pts, k, fill, stroke) => {
    g.beginPath();
    for (const [x, y] of pts) g.lineTo(x * k, y * k);
    g.closePath();
    g.fillStyle = `rgb(${fill})`;
    g.fill();
    if (stroke) {
      g.strokeStyle = `rgb(${stroke})`;
      g.lineWidth = 1;
      g.stroke();
    }
  };

  /* ---------- LunarLander ---------- */
  const SCALE = 30;
  const VW = 600;
  const VH = 400;
  class LunarLander extends PhysicsEnv {
    y_up = true;
    size = [VW, VH];
    constructor({
      continuous = false,
      gravity = -10,
      enable_wind = false,
      wind_power = 15,
      turbulence_power = 1.5,
    } = {}) {
      super();
      need();
      if (!(-12 < gravity && gravity < 0))
        throw new Error(`gravity (current value: ${gravity}) must be between -12 and 0`);
      Object.assign(this, { continuous, gravity, enable_wind, wind_power, turbulence_power });
      const high = [2.5, 2.5, 10, 10, 2 * PI, 10, 1, 1];
      this.observation_space = new Box(
        high.map((h, i) => (i < 6 ? -h : 0)),
        high,
        [8],
        'float32',
      );
      this.action_space = continuous ? new Box(-1, 1, [2], 'float32') : new Discrete(4);
    }
    reset({ seed = null } = {}) {
      this._seed(seed);
      this.close();
      const w = (this.world = new World(0, this.gravity));
      const g = this.np_random;
      const W = VW / SCALE;
      const H = VH / SCALE;
      const N = 11;
      this.game_over = false;
      this.prev_shaping = null;
      this.flame = [];
      const height = g.uniform(0, H / 2, N + 1);
      const xs = Array.from({ length: N }, (_, i) => (W / (N - 1)) * i);
      this.helipad_x1 = xs[4];
      this.helipad_x2 = xs[6];
      this.helipad_y = H / 4;
      height.fill(this.helipad_y, 3, 8);
      const ys = xs.map((_, i) => 0.33 * (height[(i + N) % (N + 1)] + height[i] + height[i + 1]));
      this.moon = w.body(false).fixture([
        [0, 0],
        [W, 0],
      ]);
      this.sky_polys = [];
      for (let i = 0; i < N - 1; i++) {
        const p1 = [xs[i], ys[i]];
        const p2 = [xs[i + 1], ys[i + 1]];
        this.moon.fixture([p1, p2], { friction: 0.1 });
        this.sky_polys.push([p1, p2, [p2[0], H], [p1[0], H]]);
      }
      const x0 = VW / SCALE / 2;
      this.lander = w.body(true, x0, H).fixture(
        [
          [-14, 17],
          [-17, 0],
          [-17, -10],
          [17, -10],
          [17, 0],
          [14, 17],
        ].map(([x, y]) => [x / SCALE, y / SCALE]),
        { density: 5, friction: 0.1, category: 0x10, mask: 1 },
      );
      const fx = g.uniform(-1000, 1000, 1)[0];
      const fy = g.uniform(-1000, 1000, 1)[0];
      this.lander.force(fx, fy);
      if (this.enable_wind) {
        this.wind_idx = -9999 + g.integers(19998);
        this.torque_idx = -9999 + g.integers(19998);
      }
      this.legs = [-1, 1].map((i) => {
        const leg = w
          .body(true, x0 - (i * 20) / SCALE, H, i * 0.05)
          .box(2 / SCALE, 8 / SCALE, { density: 1, category: 0x20, mask: 1 });
        leg.ground_contact = false;
        w.joint(this.lander, leg, [0, 0], [(i * 20) / SCALE, 18 / SCALE], {
          torque: 40,
          speed: 0.3 * i,
          lower: i < 0 ? 0.9 - 0.5 : -0.9,
          upper: i < 0 ? 0.9 : -0.9 + 0.5,
        });
        return leg;
      });
      return [this.step(this.continuous ? [0, 0] : 0)[0], {}];
    }
    step(action) {
      const L = this.lander;
      const g = this.np_random;
      const [a, b] = this.legs;
      if (this.enable_wind && !(a.ground_contact || b.ground_contact)) {
        const gust = (i) => tanh(sin(0.02 * i) + sin(PI * 0.01 * i));
        L.force(gust(this.wind_idx++) * this.wind_power, 0);
        L.torque(gust(this.torque_idx++) * this.turbulence_power);
      }
      const s = L.state;
      const tip = [sin(s.angle), cos(s.angle)];
      const side = [-tip[1], tip[0]];
      const d = [0, 0].map(() => g.uniform(-1, 1, 1)[0] / SCALE);
      const main = this.continuous ? clip(action[0], -1, 1) : 0;
      const turn = this.continuous ? clip(action[1], -1, 1) : 0;
      let m_power = 0;
      let s_power = 0;
      if (this.continuous ? main > 0 : action === 2) {
        m_power = this.continuous ? (main + 1) * 0.5 : 1;
        const ox = tip[0] * (4 / SCALE + 2 * d[0]) + side[0] * d[1];
        const oy = -tip[1] * (4 / SCALE + 2 * d[0]) - side[1] * d[1];
        L.impulse(-ox * 13 * m_power, -oy * 13 * m_power, s.x + ox, s.y + oy);
        this._puff(s.x + ox, s.y + oy, ox * 13 * m_power, oy * 13 * m_power, m_power);
      }
      if (this.continuous ? abs(turn) > 0.5 : action === 1 || action === 3) {
        const dir = this.continuous ? sign(turn) : action - 2;
        s_power = this.continuous ? clip(abs(turn), 0.5, 1) : 1;
        const ox = tip[0] * d[0] + side[0] * (3 * d[1] + (dir * 12) / SCALE);
        const oy = -tip[1] * d[0] - side[1] * (3 * d[1] + (dir * 12) / SCALE);
        const p = L.state;
        const x = p.x + ox - (tip[0] * 17) / SCALE;
        const y = p.y + oy + (tip[1] * 14) / SCALE;
        L.impulse(-ox * 0.6 * s_power, -oy * 0.6 * s_power, x, y);
        this._puff(x, y, ox * 3 * s_power, oy * 3 * s_power, s_power * 0.7);
      }
      this.world.step(1 / FPS, 180, 60, (begins, A, B) => {
        if (begins && (A === L.ptr || B === L.ptr)) this.game_over = true;
        for (const leg of this.legs)
          if (A === leg.ptr || B === leg.ptr) leg.ground_contact = begins;
      });
      const p = L.state;
      const half = VW / SCALE / 2;
      const tall = VH / SCALE / 2;
      const o = [
        (p.x - half) / half,
        (p.y - (this.helipad_y + 18 / SCALE)) / tall,
        (p.vx * half) / FPS,
        (p.vy * tall) / FPS,
        p.angle,
        (20 * p.w) / FPS,
        +a.ground_contact,
        +b.ground_contact,
      ];
      const shaping =
        -100 * sqrt(o[0] * o[0] + o[1] * o[1]) -
        100 * sqrt(o[2] * o[2] + o[3] * o[3]) -
        100 * abs(o[4]) +
        10 * o[6] +
        10 * o[7];
      let reward = this.prev_shaping === null ? 0 : shaping - this.prev_shaping;
      let terminated = false;
      this.prev_shaping = shaping;
      reward -= m_power * 0.3;
      reward -= s_power * 0.03;
      if (this.game_over || abs(o[0]) >= 1) {
        terminated = true;
        reward = -100;
      }
      if (!p.awake) {
        terminated = true;
        reward = 100;
      }
      return [F(o), reward, terminated, false, {}];
    }
    // Exhaust is only for show. In Gymnasium it is simulated too, but it never touches the lander.
    _puff(x, y, vx, vy, ttl) {
      this.flame.push({ x, y, vx: vx * 2, vy: vy * 2, ttl });
      if (this.flame.length > 40) this.flame.shift();
    }
    draw(g) {
      g.fillStyle = '#fff';
      g.fillRect(0, 0, VW, VH);
      // One outline instead of Gymnasium's strips, so no seams show when the picture is scaled
      const horizon = [this.sky_polys[0][0], ...this.sky_polys.map((p) => p[1])];
      const top = VH / SCALE;
      shape(g, [...horizon, [VW / SCALE, top], [0, top]], SCALE, [0, 0, 0], [0, 0, 0]);
      for (const p of this.flame) {
        p.ttl -= 0.05;
        p.x += p.vx / 30;
        p.y += p.vy / 30;
        if (p.ttl < 0) continue;
        g.beginPath();
        g.arc(p.x * SCALE, p.y * SCALE, 2, 0, 7);
        g.fillStyle = `rgb(${[0.15 + p.ttl, 0.5 * p.ttl, 0.5 * p.ttl].map((c) => min(255, (max(0.2, c) * 255) | 0))})`;
        g.fill();
      }
      this.flame = this.flame.filter((p) => p.ttl > 0);
      for (const b of [this.lander, ...this.legs])
        shape(g, b.outline(), SCALE, [128, 102, 230], [77, 77, 128]);
      for (const x of [this.helipad_x1, this.helipad_x2]) {
        const X = x * SCALE;
        const Y = this.helipad_y * SCALE;
        g.fillStyle = '#fff';
        g.fillRect(X, Y, 1, 50);
        shape(
          g,
          [
            [X, Y + 50],
            [X, Y + 40],
            [X + 25, Y + 45],
          ],
          1,
          [204, 204, 0],
        );
      }
    }
  }

  /* ---------- BipedalWalker ---------- */
  const STEP = 14 / SCALE;
  const LENGTH = 200;
  const HEIGHT = VH / SCALE / 4;
  const LEG_W = 8 / SCALE;
  const LEG_H = 34 / SCALE;
  const LEG_DOWN = -8 / SCALE;
  const LIDAR = 160 / SCALE;
  class BipedalWalker extends PhysicsEnv {
    y_up = true;
    size = [VW, VH];
    constructor({ hardcore = false } = {}) {
      super();
      need();
      this.hardcore = hardcore;
      this.world = new World(0, -10);
      this.terrain = null;
      const h = [PI, 5, 5, 5, PI, 5, PI, 5, 5, PI, 5, PI, 5, 5, ...Array(10).fill(1)];
      this.observation_space = new Box(
        h.map((x, i) => (i === 8 || i === 13 ? 0 : -x)),
        h,
        [24],
        'float32',
      );
      this.action_space = new Box(-1, 1, [4], 'float32');
    }
    _ground(v) {
      this.terrain.push(
        Object.assign(this.world.body(false).fixture(v, { friction: 2.5 }), { fill: v.length > 2 }),
      );
    }
    _terrain() {
      const g = this.np_random;
      const GRASS = 0;
      const STUMP = 1;
      const STAIRS = 2;
      const PIT = 3;
      const X = (this.terrain_x = []);
      const Y = (this.terrain_y = []);
      let state = GRASS;
      let velocity = 0;
      let y = HEIGHT;
      let counter = 20;
      let oneshot = false;
      let steps = 0;
      let width = 0;
      let high = 0;
      let original = 0;
      this.terrain = [];
      for (let i = 0; i < LENGTH; i++) {
        const x = i * STEP;
        X.push(x);
        if (state === GRASS && !oneshot) {
          velocity = 0.8 * velocity + 0.01 * sign(HEIGHT - y);
          if (i > 20) velocity += g.uniform(-1, 1, 1)[0] / SCALE;
          y += velocity;
        } else if (state === PIT && oneshot) {
          counter = 3 + g.integers(2);
          const p = [
            [x, y],
            [x + STEP, y],
            [x + STEP, y - 4 * STEP],
            [x, y - 4 * STEP],
          ];
          this._ground(p);
          this._ground(p.map(([a, b]) => [a + STEP * counter, b]));
          counter += 2;
          original = y;
        } else if (state === PIT) {
          y = original;
          if (counter > 1) y -= 4 * STEP;
        } else if (state === STUMP && oneshot) {
          counter = 1 + g.integers(2);
          this._ground([
            [x, y],
            [x + counter * STEP, y],
            [x + counter * STEP, y + counter * STEP],
            [x, y + counter * STEP],
          ]);
        } else if (state === STAIRS && oneshot) {
          high = g.random() > 0.5 ? 1 : -1;
          width = 4 + g.integers(1);
          steps = 3 + g.integers(2);
          original = y;
          for (let s = 0; s < steps; s++)
            this._ground([
              [x + s * width * STEP, y + s * high * STEP],
              [x + (1 + s) * width * STEP, y + s * high * STEP],
              [x + (1 + s) * width * STEP, y + (-1 + s * high) * STEP],
              [x + s * width * STEP, y + (-1 + s * high) * STEP],
            ]);
          counter = steps * width;
        } else if (state === STAIRS)
          y = original + ((steps * width - counter - high) / width) * high * STEP;
        oneshot = false;
        Y.push(y);
        if (--counter === 0) {
          counter = 5 + g.integers(5);
          state = state === GRASS && this.hardcore ? 1 + g.integers(3) : GRASS;
          oneshot = true;
        }
      }
      for (let i = 0; i < LENGTH - 1; i++)
        this._ground([
          [X[i], Y[i]],
          [X[i + 1], Y[i + 1]],
        ]);
      this.terrain.reverse();
    }
    _clouds() {
      const g = this.np_random;
      const u = (m) => g.uniform(0, m, 1)[0];
      this.clouds = Array.from({ length: 10 }, () => {
        const x = u(LENGTH) * STEP;
        const y = ((VH / SCALE) * 3) / 4;
        return [0, 1, 2, 3, 4].map((a) => [
          x + 15 * STEP * sin((3.14 * 2 * a) / 5) + u(5 * STEP),
          y + 5 * STEP * cos((3.14 * 2 * a) / 5) + u(5 * STEP),
        ]);
      });
    }
    reset({ seed = null } = {}) {
      this._seed(seed);
      const w = this.world;
      if (this.terrain) {
        for (const b of [...this.terrain, this.hull, ...this.legs]) b.destroy();
        w.contacts();
      }
      this.game_over = false;
      this.prev_shaping = null;
      this.scroll = 0;
      this._terrain();
      this._clouds();
      const x = (STEP * 20) / 2;
      const y = HEIGHT + 2 * LEG_H;
      const part = { density: 1, category: 0x20, mask: 1 };
      this.hull = w.body(true, x, y).fixture(
        [
          [-30, 9],
          [6, 9],
          [34, 1],
          [34, -8],
          [-30, -8],
        ].map(([a, b]) => [a / SCALE, b / SCALE]),
        { density: 5, friction: 0.1, category: 0x20, mask: 1 },
      );
      this.hull.force(this.np_random.uniform(-5, 5, 1)[0], 0);
      this.legs = [];
      this.joints = [];
      for (const i of [-1, 1]) {
        const leg = w
          .body(true, x, y - LEG_H / 2 - LEG_DOWN, i * 0.05)
          .box(LEG_W / 2, LEG_H / 2, part);
        this.joints.push(
          w.joint(this.hull, leg, [0, LEG_DOWN], [0, LEG_H / 2], {
            torque: 80,
            speed: i,
            lower: -0.8,
            upper: 1.1,
          }),
        );
        const lower = w
          .body(true, x, y - (LEG_H * 3) / 2 - LEG_DOWN, i * 0.05)
          .box((0.8 * LEG_W) / 2, LEG_H / 2, part);
        this.joints.push(
          w.joint(leg, lower, [0, -LEG_H / 2], [0, LEG_H / 2], {
            torque: 80,
            speed: 1,
            lower: -1.6,
            upper: -0.1,
          }),
        );
        lower.ground_contact = false;
        this.legs.push(leg, lower);
      }
      return [this.step(new Float32Array(4))[0], {}];
    }
    step(action) {
      const J = this.joints;
      const H = this.hull;
      const r = action instanceof Float32Array ? f32 : (x) => x;
      const strength = (i) => min(abs(action[i]), 1);
      J.forEach((j, i) => {
        j.motorSpeed = (i % 2 ? 6 : 4) * sign(action[i]);
        j.maxMotorTorque = r(80 * strength(i));
      });
      this.world.step(1 / FPS, 180, 60, (begins, A, B) => {
        if (begins && (A === H.ptr || B === H.ptr)) this.game_over = true;
        for (const leg of [this.legs[1], this.legs[3]])
          if (A === leg.ptr || B === leg.ptr) leg.ground_contact = begins;
      });
      const p = H.state;
      this.lidar = Array.from({ length: 10 }, (_, i) => {
        const x = p.x + sin((1.5 * i) / 10) * LIDAR;
        const y = p.y - cos((1.5 * i) / 10) * LIDAR;
        return this.world.ray(p.x, p.y, x, y);
      });
      const o = [
        p.angle,
        (2 * p.w) / FPS,
        (0.3 * p.vx * (VW / SCALE)) / FPS,
        (0.3 * p.vy * (VH / SCALE)) / FPS,
        J[0].angle,
        J[0].speed / 4,
        J[1].angle + 1,
        J[1].speed / 6,
        +this.legs[1].ground_contact,
        J[2].angle,
        J[2].speed / 4,
        J[3].angle + 1,
        J[3].speed / 6,
        +this.legs[3].ground_contact,
        ...this.lidar,
      ];
      this.scroll = p.x - VW / SCALE / 5;
      const shaping = (130 * p.x) / SCALE - 5 * abs(o[0]);
      let reward = this.prev_shaping === null ? 0 : shaping - this.prev_shaping;
      let terminated = false;
      this.prev_shaping = shaping;
      // With float32 actions NumPy keeps this subtraction in float32
      for (let i = 0; i < 4; i++) reward = r(r(reward) - r(r(0.00035 * 80) * strength(i)));
      if (this.game_over || p.x < 0) {
        reward = -100;
        terminated = true;
      }
      if (p.x > (LENGTH - 10) * STEP) terminated = true;
      return [F(o), reward, terminated, false, {}];
    }
    draw(g) {
      const s = this.scroll;
      const k = SCALE;
      const p = this.hull.state;
      g.fillStyle = 'rgb(215,215,255)';
      g.fillRect(0, 0, VW, VH);
      g.save();
      g.translate(-s * k, 0);
      for (const c of this.clouds)
        shape(
          g,
          c.map(([x, y]) => [x + s / 2, y]),
          k,
          [255, 255, 255],
        );
      const X = this.terrain_x;
      const Y = this.terrain_y;
      for (let i = 0; i < LENGTH - 1; i++)
        if (X[i + 1] >= s && X[i] <= s + VW / k)
          shape(
            g,
            [
              [X[i], Y[i]],
              [X[i + 1], Y[i + 1]],
              [X[i + 1], 0],
              [X[i], 0],
            ],
            k,
            [102, 153, 76],
            [102, 153, 76],
          );
      for (const t of this.terrain)
        if (t.fill) shape(g, t.outline(), k, [255, 255, 255], [153, 153, 153]);
      for (let i = 0; i < LENGTH - 1; i++)
        if (X[i + 1] >= s && X[i] <= s + VW / k) {
          g.beginPath();
          g.moveTo(X[i] * k, Y[i] * k);
          g.lineTo(X[i + 1] * k, Y[i + 1] * k);
          g.strokeStyle = `rgb(76,${i % 2 ? 204 : 255},76)`;
          g.lineWidth = 1.5;
          g.stroke();
        }
      const ray = (this._ray = ((this._ray ?? 0) + 0.25) % 10);
      const i = ray | 0;
      const f = this.lidar[i];
      g.beginPath();
      g.moveTo(p.x * k, p.y * k);
      g.lineTo((p.x + sin(0.15 * i) * LIDAR * f) * k, (p.y - cos(0.15 * i) * LIDAR * f) * k);
      g.strokeStyle = 'red';
      g.lineWidth = 1;
      g.stroke();
      this.legs.forEach((l, n) => {
        const q = n < 2 ? 25 : -25;
        shape(g, l.outline(), k, [153 + q, 76 + q, 127 + q], [102 + q, 51 + q, 76 + q]);
      });
      shape(g, this.hull.outline(), k, [127, 51, 229], [76, 76, 127]);
      const fx = STEP * 3 * k;
      const fy = HEIGHT * k;
      g.fillStyle = '#000';
      g.fillRect(fx, fy, 1, 50);
      shape(
        g,
        [
          [fx, fy + 50],
          [fx, fy + 40],
          [fx + 25, fy + 45],
        ],
        1,
        [230, 51, 0],
        [0, 0, 0],
      );
      g.restore();
    }
  }

  /* ---------- CarRacing ---------- */
  const S = 0.02;
  const ENGINE = 100000000 * S * S;
  const INERTIA = 4000 * S * S;
  const FRICTION = 1000000 * S * S;
  const WR = 27;
  const WW = 14;
  const WHEELS = [
    [-55, 80],
    [55, 80],
    [-55, -82],
    [55, -82],
  ];
  const HULL = [
    [
      [-60, 130],
      [60, 130],
      [60, 110],
      [-60, 110],
    ],
    [
      [-15, 120],
      [15, 120],
      [20, 20],
      [-20, 20],
    ],
    [
      [25, 20],
      [50, -10],
      [50, -40],
      [20, -90],
      [-20, -90],
      [-50, -40],
      [-50, -10],
      [-25, 20],
    ],
    [
      [-50, -120],
      [50, -120],
      [50, -90],
      [-50, -90],
    ],
  ];
  const small = (p) => p.map(([x, y]) => [x * S, y * S]);
  class Car {
    constructor(world, angle, x, y) {
      this.hull = world.body(true, x, y, angle);
      for (const p of HULL) this.hull.fixture(small(p), { density: 1 });
      this.wheels = WHEELS.map(([wx, wy]) => {
        const w = world.body(true, x + wx * S, y + wy * S, angle).fixture(
          small([
            [-WW, WR],
            [WW, WR],
            [WW, -WR],
            [-WW, -WR],
          ]),
          { density: 0.1, category: 0x20, mask: 1 },
        );
        Object.assign(w, {
          wheel_rad: WR * S,
          gas: 0,
          brake: 0,
          steer: 0,
          phase: 0,
          omega: 0,
          tiles: new Set(),
        });
        w.joint = world.joint(this.hull, w, [wx * S, wy * S], [0, 0], {
          torque: 180 * 900 * S * S,
          speed: 0,
          lower: -0.4,
          upper: 0.4,
        });
        return w;
      });
    }
    gas(g) {
      g = clip(g, 0, 1);
      for (const w of this.wheels.slice(2)) w.gas += min(g - w.gas, 0.1);
    }
    brake(b) {
      for (const w of this.wheels) w.brake = b;
    }
    steer(s) {
      this.wheels[0].steer = this.wheels[1].steer = s;
    }
    step(dt) {
      for (const w of this.wheels) {
        const e = w.steer - w.joint.angle;
        w.joint.motorSpeed = sign(e) * min(50 * abs(e), 3);
        let limit = FRICTION * 0.6;
        for (const t of w.tiles) limit = max(limit, FRICTION * t.road_friction);
        const fo = w.vector(0, 1);
        const si = w.vector(1, 0);
        const { vx, vy } = w.state;
        const vf = fo[0] * vx + fo[1] * vy;
        const vs = si[0] * vx + si[1] * vy;
        w.omega += (dt * ENGINE * w.gas) / INERTIA / (abs(w.omega) + 5);
        if (w.brake >= 0.9) w.omega = 0;
        else if (w.brake > 0) w.omega += -sign(w.omega) * min(15 * w.brake, abs(w.omega));
        w.phase += w.omega * dt;
        let f = -vf + w.omega * w.wheel_rad;
        let p = -vs;
        f *= 205000 * S * S;
        p *= 205000 * S * S;
        const force = sqrt(f * f + p * p);
        if (abs(force) > limit) {
          f /= force;
          p /= force;
          f *= limit;
          p *= limit;
        }
        w.omega -= (dt * f * w.wheel_rad) / INERTIA;
        w.force(p * si[0] + f * fo[0], p * si[1] + f * fo[1]);
      }
    }
    destroy() {
      this.hull.destroy();
      for (const w of this.wheels) w.destroy();
    }
  }
  const CS = 6;
  const RAD = 900 / CS;
  const FIELD = 2000 / CS;
  const DETAIL = 21 / CS;
  const TURN = 0.31;
  const ROAD = 40 / CS;
  const BORDER = 8 / CS;
  const GRASS = FIELD / 20;
  const MARGIN = max(GRASS, ROAD, DETAIL) * sqrt(2) * 2.7 * CS;
  const WW_ = 1000;
  const WH = 800;
  const at = (a, i) => a[i < 0 ? i + a.length : i];
  const rgb = (c) => ((c[0] | 0) << 16) | ((c[1] | 0) << 8) | (c[2] | 0);
  let digits = null;
  const grass = [];
  for (let x = -20; x < 20; x += 2)
    for (let y = -20; y < 20; y += 2)
      grass.push([
        [GRASS * x + GRASS, GRASS * y],
        [GRASS * x, GRASS * y],
        [GRASS * x, GRASS * y + GRASS],
        [GRASS * x + GRASS, GRASS * y + GRASS],
      ]);
  const field = [
    [
      [FIELD, FIELD],
      [FIELD, -FIELD],
      [-FIELD, -FIELD],
      [-FIELD, FIELD],
    ],
  ];
  class CarRacing extends PhysicsEnv {
    size = [WW_, WH];
    constructor({ lap_complete_percent = 0.95, domain_randomize = false, continuous = true } = {}) {
      super();
      need();
      Object.assign(this, {
        lap_complete_percent,
        domain_randomize,
        continuous,
        world: new World(0, 0),
        road: null,
        car: null,
      });
      if (domain_randomize) this._colors();
      else {
        this.road_color = [102, 102, 102];
        this.bg_color = [102, 204, 102];
        this.grass_color = [102, 230, 102];
      }
      this.action_space = continuous
        ? new Box([-1, 0, 0], [1, 1, 1], [3], 'float32')
        : new Discrete(5);
      this.observation_space = new Box(0, 255, [96, 96, 3], 'uint8');
    }
    _colors() {
      const g = this.np_random;
      this.road_color = [...g.uniform(0, 210, 3)];
      this.bg_color = [...g.uniform(0, 210, 3)];
      this.grass_color = [...this.bg_color];
      this.grass_color[g.integers(3)] += 20;
    }
    _track() {
      const g = this.np_random;
      const N = 12;
      const C = [];
      for (let c = 0; c < N; c++) {
        let alpha = (2 * PI * c) / N + g.uniform(0, (2 * PI * 1) / N, 1)[0];
        let rad = g.uniform(RAD / 3, RAD, 1)[0];
        if (c === 0) {
          alpha = 0;
          rad = 1.5 * RAD;
        }
        if (c === N - 1) {
          alpha = (2 * PI * c) / N;
          this.start_alpha = (2 * PI * -0.5) / N;
          rad = 1.5 * RAD;
        }
        C.push([alpha, rad * cos(alpha), rad * sin(alpha)]);
      }
      this.road = [];
      let x = 1.5 * RAD;
      let y = 0;
      let beta = 0;
      let dest = 0;
      let laps = 0;
      let other = false;
      let track = [];
      let dx;
      let dy;
      for (let left = 2500; ;) {
        let alpha = atan2(y, x);
        if (other && alpha > 0) {
          laps++;
          other = false;
        }
        if (alpha < 0) {
          other = true;
          alpha += 2 * PI;
        }
        for (;;) {
          let failed = true;
          for (;;) {
            let da;
            [da, dx, dy] = C[dest % N];
            if (alpha <= da) {
              failed = false;
              break;
            }
            if (++dest % N === 0) break;
          }
          if (!failed) break;
          alpha -= 2 * PI;
        }
        const rx = cos(beta);
        const ry = sin(beta);
        const px = -ry;
        const py = rx;
        let proj = rx * (dx - x) + ry * (dy - y);
        while (beta - alpha > 1.5 * PI) beta -= 2 * PI;
        while (beta - alpha < -1.5 * PI) beta += 2 * PI;
        const before = beta;
        proj *= CS;
        if (proj > 0.3) beta -= min(TURN, abs(0.001 * proj));
        if (proj < -0.3) beta += min(TURN, abs(0.001 * proj));
        x += px * DETAIL;
        y += py * DETAIL;
        track.push([alpha, before * 0.5 + beta * 0.5, x, y]);
        if (laps > 4 || --left === 0) break;
      }
      let i1 = -1;
      let i2 = -1;
      for (let i = track.length; ;) {
        if (--i === 0) return false;
        const pass = track[i][0] > this.start_alpha && track[i - 1][0] <= this.start_alpha;
        if (pass && i2 === -1) i2 = i;
        else if (pass && i1 === -1) {
          i1 = i;
          break;
        }
      }
      track = track.slice(i1, i2 - 1);
      const n = track.length;
      const first = track[0];
      const last = track[n - 1];
      const q = (a) => a * a;
      if (
        sqrt(q(cos(first[1]) * (first[2] - last[2])) + q(sin(first[1]) * (first[3] - last[3]))) >
        DETAIL
      )
        return false;
      const border = track.map((_, i) => {
        let good = true;
        let side = 0;
        for (let k = 0; k < 4; k++) {
          const d = at(track, i - k)[1] - at(track, i - k - 1)[1];
          good &&= abs(d) > TURN * 0.2;
          side += sign(d);
        }
        return good && abs(side) === 4;
      });
      for (let i = 0; i < n; i++)
        for (let k = 0; k < 4; k++) {
          const j = i - k < 0 ? i - k + n : i - k;
          border[j] ||= border[i];
        }
      for (let i = 0; i < n; i++) {
        const [, b1, x1, y1] = track[i];
        const [, b2, x2, y2] = at(track, i - 1);
        const right = (px, py, b, w) => [px + w * cos(b), py + w * sin(b)];
        const left = (px, py, b, w) => [px - w * cos(b), py - w * sin(b)];
        const v = [
          left(x1, y1, b1, ROAD),
          right(x1, y1, b1, ROAD),
          right(x2, y2, b2, ROAD),
          left(x2, y2, b2, ROAD),
        ];
        const t = this.world.body(false).fixture(v, { sensor: true });
        const c = 0.01 * (i % 3) * 255;
        Object.assign(t, {
          color: this.road_color.map((r) => r + c),
          road_visited: false,
          road_friction: 1,
          idx: i,
        });
        this.road_poly.push([v, t]);
        this.road.push(t);
        this.tiles.set(t.ptr, t);
        if (border[i]) {
          const s = sign(b2 - b1);
          this.road_poly.push([
            [
              right(x1, y1, b1, s * ROAD),
              right(x1, y1, b1, s * (ROAD + BORDER)),
              right(x2, y2, b2, s * (ROAD + BORDER)),
              right(x2, y2, b2, s * ROAD),
            ],
            { color: i % 2 ? [255, 0, 0] : [255, 255, 255] },
          ]);
        }
      }
      this.track = track;
      return true;
    }
    reset({ seed = null, options = null } = {}) {
      this._seed(seed);
      if (this.road?.length) {
        for (const t of this.road) t.destroy();
        this.car.destroy();
        this.world.contacts();
      }
      Object.assign(this, {
        reward: 0,
        prev_reward: 0,
        tile_visited_count: 0,
        t: 0,
        new_lap: false,
        road_poly: [],
        tiles: new Map(),
      });
      if (this.domain_randomize && (options?.randomize ?? true)) this._colors();
      while (!this._track());
      const [, b, x, y] = this.track[0];
      this.car = new Car(this.world, b, x, y);
      this.parts = new Map(this.car.wheels.map((w) => [w.ptr, w]));
      return [this.step(null)[0], {}];
    }
    step(action) {
      const car = this.car;
      if (action !== null) {
        if (this.continuous) {
          car.steer(-action[0]);
          car.gas(action[1]);
          car.brake(action[2]);
        } else {
          car.steer(-0.6 * (action === 1) + 0.6 * (action === 2));
          car.gas(0.2 * (action === 3));
          car.brake(0.8 * (action === 4));
        }
      }
      car.step(1 / FPS);
      this.world.step(1 / FPS, 180, 60, (begins, A, B) => {
        const t = this.tiles.get(B) ?? this.tiles.get(A);
        if (!t) return;
        t.color = [...this.road_color];
        const w = this.parts.get(A) ?? this.parts.get(B);
        if (!w) return;
        if (!begins) return void w.tiles.delete(t);
        w.tiles.add(t);
        if (!t.road_visited) {
          t.road_visited = true;
          this.reward += 1000 / this.track.length;
          this.tile_visited_count++;
          if (
            t.idx === 0 &&
            this.tile_visited_count / this.track.length > this.lap_complete_percent
          )
            this.new_lap = true;
        }
      });
      this.t += 1 / FPS;
      const state = this._pixels();
      const info = {};
      let reward = 0;
      let terminated = false;
      if (action !== null) {
        this.reward -= 0.1;
        reward = this.reward - this.prev_reward;
        this.prev_reward = this.reward;
        if (this.tile_visited_count === this.track.length || this.new_lap) {
          terminated = true;
          info.lap_finished = true;
        }
        const { x, y } = car.hull.state;
        if (abs(x) > FIELD || abs(y) > FIELD) {
          terminated = true;
          info.lap_finished = false;
          reward = -100;
        }
      }
      return [state, reward, terminated, false, info];
    }
    /** The observation, drawn exactly as pygame draws it: 1000 x 800, then shrunk to 96 x 96. */
    _pixels() {
      const R = raster();
      const M = R.memory.buffer;
      const pts = new Float64Array(M, R.pointsAt(), 8 * 4096);
      const col = new Uint32Array(M, R.colorsAt(), 4096);
      const h = this.car.hull.state;
      // pygame's Vector2.rotate_rad, with its shortcut near right angles
      const turn = (a) => {
        const T = 2 * PI;
        a %= T;
        if (a < 0) a += T;
        if ((a + 1e-6) % (PI / 2) < 2e-6) {
          const k = Math.trunc((a + 1e-6) / (PI / 2)) % 4;
          return [[0, 1, 0, -1][k], [1, 0, -1, 0][k]];
        }
        return [sin(a), cos(a)];
      };
      const [s, c] = turn(-h.angle);
      const zoom = 0.1 * CS * max(1 - this.t, 0) + 2.7 * CS * min(this.t, 1);
      const sx = -h.x * zoom;
      const sy = -h.y * zoom;
      const tx = WW_ / 2 + (c * sx - s * sy);
      const ty = WH / 4 + (s * sx + c * sy);
      const quads = (list, color, margin) => {
        list.forEach((q, i) => {
          q.forEach(([x, y], j) => {
            pts[8 * i + 2 * j] = x;
            pts[8 * i + 2 * j + 1] = y;
          });
          col[i] = color(i);
        });
        R.quads(list.length, s, c, zoom, tx, ty, margin);
      };
      R.clear();
      quads(field, () => rgb(this.bg_color), -1);
      quads(grass, () => rgb(this.grass_color), MARGIN);
      quads(
        this.road_poly.map((p) => p[0]),
        (i) => rgb(this.road_poly[i][1].color),
        MARGIN,
      );
      const poly = (q, color, sinA = s, cosA = c, z = zoom, X = tx, Y = ty) => {
        q.forEach(([x, y], j) => {
          pts[2 * j] = x;
          pts[2 * j + 1] = y;
        });
        R.polygon(q.length, color, sinA, cosA, z, X, Y);
      };
      for (const w of this.car.wheels) {
        poly(w.outline(), 0);
        const s1 = sin(w.phase);
        const s2 = sin(w.phase + 1.2);
        let c1 = cos(w.phase);
        let c2 = cos(w.phase + 1.2);
        if (s1 > 0 && s2 > 0) continue;
        if (s1 > 0) c1 = sign(c1);
        if (s2 > 0) c2 = sign(c2);
        poly(
          [
            [-WW * S, WR * c1 * S],
            [WW * S, WR * c1 * S],
            [WW * S, WR * c2 * S],
            [-WW * S, WR * c2 * S],
          ].map((p) => w.point(...p)),
          0x4d4d4d,
        );
      }
      for (let k = 0; k < 4; k++) poly(this.car.hull.outline(k), 0xcc0000);
      R.flip();
      // Dashboard
      const flat = (q, color) => poly(q, color, 0, 1, 1, 0, 0);
      const a = WW_ / 40;
      const b = WH / 40;
      const H = WH;
      const W = this.car.wheels;
      const fast = sqrt(h.vx * h.vx + h.vy * h.vy);
      flat(
        [
          [WW_, H],
          [WW_, H - 5 * b],
          [0, H - 5 * b],
          [0, H],
        ],
        0,
      );
      const up = (v, p, k, color) => {
        if (abs(v) > 1e-4)
          flat(
            [
              [p * a, H - (b + b * (k * v))],
              [(p + 1) * a, H - (b + b * (k * v))],
              [(p + 1) * a, H - b],
              [p * a, H - b],
            ],
            color,
          );
      };
      const across = (v, p, k, color) => {
        if (abs(v) > 1e-4)
          flat(
            [
              [p * a, H - 4 * b],
              [(p + k * v) * a, H - 4 * b],
              [(p + k * v) * a, H - 2 * b],
              [p * a, H - 2 * b],
            ],
            color,
          );
      };
      up(fast, 5, 0.02, 0xffffff);
      up(W[0].omega, 7, 0.01, 0x0000ff);
      up(W[1].omega, 8, 0.01, 0x0000ff);
      up(W[2].omega, 9, 0.01, 0x3300ff);
      up(W[3].omega, 10, 0.01, 0x3300ff);
      across(W[0].joint.angle, 20, -10, 0x00ff00);
      across(h.w, 30, -0.8, 0xff0000);
      this._score(R);
      R.shrink();
      return new Uint8Array(M, R.imageAt(), 27648).slice();
    }
    _score(R) {
      if (!digits) {
        const px = Uint8Array.from(atob(PIXELS), (c) => c.charCodeAt(0));
        new Uint8Array(R.memory.buffer, R.glyphsAt(), px.length).set(px);
        let o = 0;
        digits = {};
        for (const c of Object.keys(WIDTH).sort(
          (a, b) => '-0123456789'.indexOf(a) - '-0123456789'.indexOf(b),
        )) {
          digits[c] = o;
          o += WIDTH[c] * 46;
        }
      }
      // Python's f"{reward:04.0f}": halves round to even, padded with zeros to four places
      const v = this.reward;
      let n = Math.round(abs(v));
      if (abs(v) % 1 === 0.5 && n % 2) n--;
      const neg = v < 0 || Object.is(v, -0);
      const text = (neg ? '-' : '') + String(n).padStart(neg ? 3 : 4, '0');
      let x = 0;
      const xs = [0];
      for (let i = 1; i < text.length; i++) {
        x += WIDTH[text[i - 1]] * 64 + (KERN[text[i - 1] + text[i]] ?? 0);
        xs.push(Math.floor(x / 64));
      }
      const w = xs.at(-1) + WIDTH[text.at(-1)];
      const X = 60 - (w >> 1);
      const Y = 750 - 23;
      R.box(X, Y, w, 46);
      [...text].forEach((c, i) => R.glyph(digits[c], X + xs[i], Y, WIDTH[c], 46, w - xs[i]));
    }
    draw(g) {
      const R = raster();
      const c = (this._canvas ??= Object.assign(document.createElement('canvas'), {
        width: WW_,
        height: WH,
      }));
      if (this._drawn !== this.t) {
        this._pixels();
        const p = R.rgba();
        c.getContext('2d').putImageData(
          new ImageData(new Uint8ClampedArray(R.memory.buffer, p, WW_ * WH * 4).slice(), WW_, WH),
          0,
          0,
        );
        this._drawn = this.t;
      }
      g.imageSmoothingEnabled = true;
      g.drawImage(c, 0, 0);
    }
  }
  return { LunarLander, BipedalWalker, CarRacing };
}
