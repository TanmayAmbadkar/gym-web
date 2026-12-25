// gymnasium.envs.classic_control, ported from Gymnasium 1.4.0 (MIT). Acrobot's dynamics are from RLPy (BSD 3-Clause).
import { Env, register } from './core.js';
import { Box, Discrete } from './spaces.js';
import { f32, clip } from './numpy-math.js';
import { image } from './images.js';

const { sin, cos, PI } = Math;
/** Pictures here measure up from the lower left corner. */
class UpEnv extends Env {
  y_up = true;
}
const F = (a) => Float32Array.from(a);
function bounds(options, low, high) {
  low = Number(options?.low ?? low);
  high = Number(options?.high ?? high);
  if (Number.isNaN(low) || Number.isNaN(high))
    throw new Error('An option could not be converted to a float.');
  if (low > high)
    throw new Error(`Lower bound (${low}) must be lower than higher bound (${high}).`);
  return [low, high];
}
const meta = (render_fps) => ({ render_modes: ['human', 'rgb_array'], render_fps });

/* Drawing helpers. The origin is the lower left corner, as in Gymnasium's flipped surfaces. */
const rgb = (c) => `rgb(${c})`;
function poly(g, pts, x, y, a, fill) {
  g.beginPath();
  for (const [u, v] of pts) g.lineTo(x + u * cos(a) - v * sin(a), y + u * sin(a) + v * cos(a));
  g.closePath();
  g.fillStyle = rgb(fill);
  g.fill();
}
const rect = (l, r, t, b) => [
  [l, b],
  [l, t],
  [r, t],
  [r, b],
];
const disc = (g, x, y, r, fill) => {
  g.beginPath();
  g.arc(x, y, r, 0, 2 * PI);
  g.fillStyle = rgb(fill);
  g.fill();
};
const line = (g, pts) => {
  g.beginPath();
  pts.forEach((p) => g.lineTo(...p));
  g.strokeStyle = '#000';
  g.lineWidth = 1;
  g.stroke();
};

export class CartPole extends UpEnv {
  constructor({ sutton_barto_reward = false } = {}) {
    super();
    this._sutton_barto_reward = sutton_barto_reward;
    this.gravity = 9.8;
    this.masscart = 1;
    this.masspole = 0.1;
    this.total_mass = this.masspole + this.masscart;
    this.length = 0.5;
    this.polemass_length = this.masspole * this.length;
    this.force_mag = 10;
    this.tau = 0.02;
    this.kinematics_integrator = 'euler';
    this.theta_threshold_radians = (12 * 2 * PI) / 360;
    this.x_threshold = 2.4;
    const high = [this.x_threshold * 2, Infinity, this.theta_threshold_radians * 2, Infinity];
    this.action_space = new Discrete(2);
    this.observation_space = new Box(
      high.map((v) => -v),
      high,
      [4],
      'float32',
    );
    this.metadata = meta(50);
    this.state = null;
    this.steps_beyond_terminated = null;
    this.size = [600, 400];
  }
  step(action) {
    let [x, x_dot, theta, theta_dot] = this.state;
    const force = action === 1 ? this.force_mag : -this.force_mag;
    const c = cos(theta);
    const s = sin(theta);
    const { tau } = this;
    const temp = (force + this.polemass_length * (theta_dot * theta_dot) * s) / this.total_mass;
    const thetaacc =
      (this.gravity * s - c * temp) /
      (this.length * (4 / 3 - (this.masspole * (c * c)) / this.total_mass));
    const xacc = temp - (this.polemass_length * thetaacc * c) / this.total_mass;
    if (this.kinematics_integrator === 'euler') {
      x += tau * x_dot;
      x_dot += tau * xacc;
      theta += tau * theta_dot;
      theta_dot += tau * thetaacc;
    } else {
      x_dot += tau * xacc;
      x += tau * x_dot;
      theta_dot += tau * thetaacc;
      theta += tau * theta_dot;
    }
    this.state = [x, x_dot, theta, theta_dot];
    const terminated =
      x < -this.x_threshold ||
      x > this.x_threshold ||
      theta < -this.theta_threshold_radians ||
      theta > this.theta_threshold_radians;
    let reward = this._sutton_barto_reward ? 0 : 1;
    if (terminated) {
      reward = this._sutton_barto_reward ? -1 : this.steps_beyond_terminated === null ? 1 : 0;
      this.steps_beyond_terminated = (this.steps_beyond_terminated ?? -1) + 1;
    }
    return [F(this.state), reward, terminated, false, {}];
  }
  reset({ seed = null, options = null } = {}) {
    this._seed(seed);
    this.state = [...this.np_random.uniform(...bounds(options, -0.05, 0.05), 4)];
    this.steps_beyond_terminated = null;
    return [F(this.state), {}];
  }
  draw(g) {
    const scale = 600 / (this.x_threshold * 2);
    const x = this.state[0] * scale + 300;
    const len = scale * 2 * this.length;
    poly(g, rect(-25, 25, 15, -15), x, 100, 0, [0, 0, 0]);
    poly(g, rect(-5, 5, len - 5, -5), x, 107.5, -this.state[2], [202, 152, 101]);
    disc(g, x, 107.5, 5, [129, 132, 203]);
    line(g, [
      [0, 100],
      [600, 100],
    ]);
  }
}

class Hill extends UpEnv {
  constructor(goal_position) {
    super();
    this.min_position = -1.2;
    this.max_position = 0.6;
    this.max_speed = 0.07;
    this.goal_position = goal_position;
    this.observation_space = new Box([-1.2, -0.07], [0.6, 0.07], [2], 'float32');
    this.metadata = meta(30);
    this.size = [600, 400];
  }
  reset({ seed = null, options = null } = {}) {
    this._seed(seed);
    this.state = [this.np_random.uniform(...bounds(options, -0.6, -0.4), 1)[0], 0];
    return [F(this.state), {}];
  }
  _height(x) {
    return sin(3 * x) * 0.45 + 0.55;
  }
  draw(g) {
    const scale = 600 / (this.max_position - this.min_position);
    const X = (x) => (x - this.min_position) * scale;
    const Y = (x) => this._height(x) * scale;
    line(
      g,
      Array.from({ length: 100 }, (_, i) => {
        const x = this.min_position + (1.8 * i) / 99;
        return [X(x), Y(x)];
      }),
    );
    const p = this.state[0];
    const a = cos(3 * p);
    const x = X(p);
    const y = 10 + Y(p);
    poly(g, rect(-20, 20, 20, 0), x, y, a, [0, 0, 0]);
    for (const w of [10, -10]) disc(g, x + w * cos(a), y + w * sin(a), 8, [128, 128, 128]);
    const fx = X(this.goal_position);
    const fy = Y(this.goal_position);
    line(g, [
      [fx, fy],
      [fx, fy + 50],
    ]);
    poly(
      g,
      [
        [0, 50],
        [0, 40],
        [25, 45],
      ],
      fx,
      fy,
      0,
      [204, 204, 0],
    );
  }
}

export class MountainCar extends Hill {
  constructor({ goal_velocity = 0 } = {}) {
    super(0.5);
    this.goal_velocity = goal_velocity;
    this.force = 0.001;
    this.gravity = 0.0025;
    this.action_space = new Discrete(3);
  }
  step(action) {
    let [x, v] = this.state;
    v = clip(
      v + ((action - 1) * this.force + cos(3 * x) * -this.gravity),
      -this.max_speed,
      this.max_speed,
    );
    x = clip(x + v, this.min_position, this.max_position);
    if (x === this.min_position && v < 0) v = 0;
    this.state = [x, v];
    return [F(this.state), -1, x >= this.goal_position && v >= this.goal_velocity, false, {}];
  }
}

export class Continuous_MountainCar extends Hill {
  constructor({ goal_velocity = 0 } = {}) {
    super(0.45);
    this.goal_velocity = goal_velocity;
    this.min_action = -1;
    this.max_action = 1;
    this.power = 0.0015;
    this.action_space = new Box(-1, 1, [1], 'float32');
  }
  reset(options) {
    this._single = false;
    return super.reset(options);
  }
  step(action) {
    // After the first step Gymnasium keeps the state in float32, and NumPy then rounds every operation to it.
    // Exact for float32 actions, this space's dtype.
    const r = this._single ? f32 : (x) => x;
    const a = action[0];
    const slope = 0.0025 * cos(r(3 * this.state[0]));
    const push =
      a >= this.min_action && a <= this.max_action
        ? f32(f32(a * f32(this.power)) - f32(slope))
        : clip(a, this.min_action, this.max_action) * this.power - slope;
    const max = r(this.max_speed);
    let [x, v] = this.state;
    v = r(v + r(push));
    if (v > max) v = max;
    if (v < -max) v = -max;
    x = r(x + v);
    if (x > r(this.max_position)) x = r(this.max_position);
    if (x < r(this.min_position)) x = r(this.min_position);
    if (x === r(this.min_position) && v < 0) v = 0;
    const terminated = x >= r(this.goal_position) && v >= this.goal_velocity;
    this.state = [f32(x), f32(v)];
    this._single = true;
    return [F(this.state), (terminated ? 100 : 0) - a ** 2 * 0.1, terminated, false, {}];
  }
}

export class Pendulum extends UpEnv {
  constructor({ g = 10 } = {}) {
    super();
    this.max_speed = 8;
    this.max_torque = 2;
    this.dt = 0.05;
    this.g = g;
    this.m = 1;
    this.l = 1;
    this.action_space = new Box(-2, 2, [1], 'float32');
    this.observation_space = new Box([-1, -1, -8], [1, 1, 8], [3], 'float32');
    this.metadata = meta(30);
    this.size = [500, 500];
    this.last_u = null;
  }
  step(action) {
    const { g, m, l, dt } = this;
    const r = action instanceof Float32Array ? f32 : (x) => x;
    const u = clip(action[0], -this.max_torque, this.max_torque);
    const [th, thdot] = this.state;
    this.last_u = u;
    let a = (th + PI) % (2 * PI);
    if (a < 0) a += 2 * PI;
    a -= PI;
    const costs = a * a + 0.1 * (thdot * thdot) + r(r(0.001) * r(u * u));
    const v = clip(
      thdot + (((3 * g) / (2 * l)) * sin(th) + r(r(3 / (m * l ** 2)) * u)) * dt,
      -this.max_speed,
      this.max_speed,
    );
    this.state = [th + v * dt, v];
    return [this._get_obs(), -costs, false, false, {}];
  }
  reset({ seed = null, options = null } = {}) {
    this._seed(seed);
    const x = Number(options?.x_init ?? PI);
    const y = Number(options?.y_init ?? 1);
    this.state = [...this.np_random.uniform([-x, -y], [x, y])];
    this.last_u = null;
    return [this._get_obs(), {}];
  }
  _get_obs() {
    const [t, v] = this.state;
    return F([cos(t), sin(t), v]);
  }
  draw(g) {
    const s = 500 / 4.4;
    const a = this.state[0] + PI / 2;
    const red = [204, 77, 77];
    poly(g, rect(0, s, 0.1 * s, -0.1 * s), 250, 250, a, red);
    disc(g, 250, 250, 0.1 * s, red);
    disc(g, 250 + s * cos(a), 250 + s * sin(a), 0.1 * s, red);
    const img = image('clockwise');
    if (this.last_u && img) {
      const w = (s * Math.abs(this.last_u)) / 2;
      g.save();
      g.translate(250, 250);
      g.scale(this.last_u > 0 ? -1 : 1, -1);
      g.drawImage(img, -w / 2, -w / 2, w, w);
      g.restore();
    }
    disc(g, 250, 250, 0.05 * s, [0, 0, 0]);
  }
}

export class Acrobot extends UpEnv {
  constructor() {
    super();
    Object.assign(this, {
      dt: 0.2,
      LINK_LENGTH_1: 1,
      LINK_LENGTH_2: 1,
      LINK_MASS_1: 1,
      LINK_MASS_2: 1,
      LINK_COM_POS_1: 0.5,
      LINK_COM_POS_2: 0.5,
      LINK_MOI: 1,
      MAX_VEL_1: 4 * PI,
      MAX_VEL_2: 9 * PI,
      AVAIL_TORQUE: [-1, 0, 1],
      torque_noise_max: 0,
      book_or_nips: 'book',
    });
    const high = [1, 1, 1, 1, this.MAX_VEL_1, this.MAX_VEL_2];
    this.action_space = new Discrete(3);
    this.observation_space = new Box(
      high.map((v) => -v),
      high,
      [6],
      'float32',
    );
    this.metadata = meta(15);
    this.size = [500, 500];
  }
  reset({ seed = null, options = null } = {}) {
    this._seed(seed);
    this.state = [...F(this.np_random.uniform(...bounds(options, -0.1, 0.1), 4))];
    return [this._get_ob(), {}];
  }
  step(a) {
    let torque = this.AVAIL_TORQUE[a];
    if (this.torque_noise_max > 0)
      torque += this.np_random.uniform(-this.torque_noise_max, this.torque_noise_max, 1)[0];
    const y = this.state;
    const h = this.dt;
    const add = (k, w) => y.map((v, i) => v + w * k[i]);
    const f = (s) => this._dsdt(s, torque);
    const k1 = f(y);
    const k2 = f(add(k1, h / 2));
    const k3 = f(add(k2, h / 2));
    const k4 = f(add(k3, h));
    const s = y.map((v, i) => v + (h / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]));
    for (const i of [0, 1]) {
      while (s[i] > PI) s[i] -= 2 * PI;
      while (s[i] < -PI) s[i] += 2 * PI;
    }
    s[2] = clip(s[2], -this.MAX_VEL_1, this.MAX_VEL_1);
    s[3] = clip(s[3], -this.MAX_VEL_2, this.MAX_VEL_2);
    this.state = s;
    const terminated = -cos(s[0]) - cos(s[1] + s[0]) > 1;
    return [this._get_ob(), terminated ? 0 : -1, terminated, false, {}];
  }
  _get_ob() {
    const s = this.state;
    return F([cos(s[0]), sin(s[0]), cos(s[1]), sin(s[1]), s[2], s[3]]);
  }
  _dsdt([t1, t2, w1, w2], a) {
    const {
      LINK_MASS_1: m1,
      LINK_MASS_2: m2,
      LINK_LENGTH_1: l1,
      LINK_COM_POS_1: c1,
      LINK_COM_POS_2: c2,
      LINK_MOI: I,
    } = this;
    const g = 9.8;
    const sq = (x) => x * x;
    const d1 = m1 * sq(c1) + m2 * (sq(l1) + sq(c2) + 2 * l1 * c2 * cos(t2)) + I + I;
    const d2 = m2 * (sq(c2) + l1 * c2 * cos(t2)) + I;
    const phi2 = m2 * c2 * g * cos(t1 + t2 - PI / 2);
    const phi1 =
      -m2 * l1 * c2 * sq(w2) * sin(t2) -
      2 * m2 * l1 * c2 * w2 * w1 * sin(t2) +
      (m1 * c1 + m2 * l1) * g * cos(t1 - PI / 2) +
      phi2;
    const top =
      this.book_or_nips === 'nips'
        ? a + (d2 / d1) * phi1 - phi2
        : a + (d2 / d1) * phi1 - m2 * l1 * c2 * sq(w1) * sin(t2) - phi2;
    const a2 = top / (m2 * sq(c2) + I - sq(d2) / d1);
    return [w1, w2, -(d2 * a2 + phi1) / d1, a2];
  }
  draw(g) {
    const s = 500 / 4.4;
    const [a, b] = this.state;
    const p = [sin(a) * s, -cos(a) * s];
    line(g, [
      [-2.2 * s + 250, s + 250],
      [2.2 * s + 250, s + 250],
    ]);
    for (const [x, y, th] of [
      [0, 0, a - PI / 2],
      [p[0], p[1], a + b - PI / 2],
    ]) {
      poly(g, rect(0, s, 0.1 * s, -0.1 * s), x + 250, y + 250, th, [0, 204, 204]);
      disc(g, x + 250, y + 250, 0.1 * s, [204, 204, 0]);
    }
  }
}

/* ---------- What the widgets need ---------- */
const DEMOS = {
  CartPole: function policy(obs) {
    // Balance: push towards the way the pole is falling.
    return 0.1 * obs[0] + 0.3 * obs[1] + 3 * obs[2] + obs[3] > 0 ? 1 : 0;
  },
  MountainCar: function policy(obs) {
    // Rock back and forth: always push the way the car is moving.
    return obs[1] < 0 ? 0 : 2;
  },
  MountainCarContinuous: function policy(obs) {
    // Rock back and forth: always push the way the car is moving.
    return [obs[1] < 0 ? -1 : 1];
  },
  Pendulum: function policy(obs) {
    // Swing up by adding energy, then balance near the top.
    const [c, s, v] = obs;
    const angle = Math.atan2(s, c);
    if (c > 0.85) return [-12 * angle - 3 * v];
    return [2 * Math.sign(v || 1) * ((v * v) / 6 + 5 * c < 5 ? 1 : -1)];
  },
  Acrobot: function policy(obs) {
    // Pump: always turn the lower link against the swing of the upper one.
    return obs[4] > 0 ? 0 : 2;
  },
};
const LABELS = {
  CartPole: [
    ['Cart', ['position', 'velocity']],
    ['Pole', ['angle', 'angular velocity']],
  ],
  MountainCar: [['Car', ['position', 'velocity']]],
  MountainCarContinuous: [['Car', ['position', 'velocity']]],
  Pendulum: [['Rod', ['cos angle', 'sin angle', 'angular velocity']]],
  Acrobot: [
    ['Joint angles', ['cos joint 1', 'sin joint 1', 'cos joint 2', 'sin joint 2']],
    ['Angular velocities', ['joint 1', 'joint 2']],
  ],
};
const ACTIONS = {
  CartPole: ['Left', 'Right'],
  MountainCar: ['Left', 'Coast', 'Right'],
  MountainCarContinuous: ['Force'],
  Pendulum: ['Torque'],
  Acrobot: ['Torque −1', 'None', 'Torque +1'],
};
const KEYS = {
  CartPole: { ArrowLeft: 0, ArrowRight: 1 },
  MountainCar: { ArrowLeft: 0, ArrowRight: 2, idle: 1 },
  Acrobot: { ArrowLeft: 0, ArrowRight: 2, idle: 1 },
};
const family = {
  name: 'Classic control',
  View: async () => (await import('./canvas-view.js')).CanvasView,
  labels: (env) => ({ observation: LABELS[env.spec.name], actions: ACTIONS[env.spec.name] }),
  demo: (spec) => DEMOS[spec.name],
  keys: (spec) => KEYS[spec.name],
};
for (const [id, C, max_episode_steps, reward_threshold] of [
  ['CartPole-v0', CartPole, 200, 195],
  ['CartPole-v1', CartPole, 500, 475],
  ['MountainCar-v0', MountainCar, 200, -110],
  ['MountainCarContinuous-v0', Continuous_MountainCar, 999, 90],
  ['Pendulum-v1', Pendulum, 200, null],
  ['Acrobot-v1', Acrobot, 500, -100],
])
  register({ id, entry_point: (k) => new C(k), max_episode_steps, reward_threshold, family });
