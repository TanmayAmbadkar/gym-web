// gymnasium.envs.toy_text, ported from Gymnasium 1.4.0 (Farama Foundation, MIT License), with its artwork.
import { Env, register } from './core.js';
import { Discrete, Tuple } from './spaces.js';
import { np_random } from './numpy-random.js';
import { image } from './images.js';

const META = { render_modes: ['human', 'rgb_array'], render_fps: 4 };
const blit = (g, name, x, y, w, h) => {
  const i = image(name);
  if (i) g.drawImage(i, x, y, w ?? i.naturalWidth, h ?? i.naturalHeight);
};
/** categorical_sample: the first outcome whose cumulative probability passes a random draw */
function categorical(p, rng) {
  const u = rng.random();
  let s = 0;
  for (let i = 0; i < p.length; i++) if ((s += p[i]) > u) return i;
  return 0;
}

/** Shared by the grid worlds: P[state][action] is a list of [probability, next state, reward, terminated]. */
class Table extends Env {
  constructor(nS, nA) {
    super();
    this.observation_space = new Discrete(nS);
    this.action_space = new Discrete(nA);
    this.metadata = META;
    this.lastaction = null;
  }
  _info(p) {
    return { prob: p };
  }
  step(a) {
    const t = this.P[this.s][a];
    const [p, s, r, end] =
      t[
        categorical(
          t.map((o) => o[0]),
          this.np_random,
        )
      ];
    this.lastaction = a;
    this.s = this._after?.(s) ?? s;
    return [this.s, r, end, false, this._info(p)];
  }
  reset({ seed = null } = {}) {
    this._seed(seed);
    this.s = categorical(this.initial_state_distrib, this.np_random);
    this.lastaction = null;
    this._begin?.();
    return [this.s, this._info(1)];
  }
}

/* ---------- FrozenLake ---------- */
export const MAPS = {
  '4x4': ['SFFF', 'FHFH', 'FFFH', 'HFFG'],
  '8x8': [
    'SFFFFFFF',
    'FFFFFFFF',
    'FFFHFFFF',
    'FFFFFHFF',
    'FFFHFFFF',
    'FHHFFFHF',
    'FHFFHFHF',
    'FFFHFFFG',
  ],
};
export function generate_random_map(size = 8, p = 0.8, seed = null) {
  const [g] = np_random(seed);
  p = Math.min(1, p);
  for (;;) {
    const b = Array.from({ length: size }, () =>
      Array.from({ length: size }, () => g.choice(['F', 'H'], [p, 1 - p])),
    );
    b[0][0] = 'S';
    b[size - 1][size - 1] = 'G';
    const seen = new Set();
    const todo = [[0, 0]];
    while (todo.length) {
      const [r, c] = todo.pop();
      const cell = b[r]?.[c];
      if (!cell || cell === 'H' || seen.has(r * size + c)) continue;
      if (cell === 'G') return b.map((x) => x.join(''));
      seen.add(r * size + c);
      todo.push([r + 1, c], [r, c + 1], [r - 1, c], [r, c - 1]);
    }
  }
}
export class FrozenLake extends Table {
  constructor({
    desc = null,
    map_name = '4x4',
    is_slippery = true,
    success_rate = 1 / 3,
    reward_schedule = [1, 0, 0],
  } = {}) {
    desc ??= map_name === null ? generate_random_map() : MAPS[map_name];
    if (!desc) throw new Error(`Unknown map_name ${map_name}`);
    const R = desc.length;
    const C = desc[0].length;
    super(R * C, 4);
    Object.assign(this, {
      desc,
      nrow: R,
      ncol: C,
      size: [Math.min(64 * C, 512), Math.min(64 * R, 512)],
    });
    const flat = desc.join('');
    const starts = [...flat].filter((c) => c === 'S').length;
    const fail = (1 - success_rate) / 2;
    this.initial_state_distrib = [...flat].map((c) => (c === 'S') / starts);
    const go = (r, c, a) => {
      if (a === 0) c = Math.max(c - 1, 0);
      else if (a === 1) r = Math.min(r + 1, R - 1);
      else if (a === 2) c = Math.min(c + 1, C - 1);
      else r = Math.max(r - 1, 0);
      const L = desc[r][c];
      return [
        r * C + c,
        reward_schedule['GHF'.includes(L) ? 'GHF'.indexOf(L) : 2],
        L === 'G' || L === 'H',
      ];
    };
    this.P = [...flat].map((L, s) =>
      [0, 1, 2, 3].map((a) =>
        L === 'G' || L === 'H'
          ? [[1, s, 0, true]]
          : is_slippery
            ? [(a + 3) % 4, a, (a + 1) % 4].map((b) => [
                b === a ? success_rate : fail,
                ...go((s / C) | 0, s % C, b),
              ])
            : [[1, ...go((s / C) | 0, s % C, a)]],
      ),
    );
  }
  draw(g) {
    const w = Math.floor(this.size[0] / this.ncol);
    const h = Math.floor(this.size[1] / this.nrow);
    const k = Math.min(w, h) / 64;
    const over = (n, W, H, x, y) => blit(g, n, x(W * k), y(H * k), W * k, H * k);
    this.desc.forEach((row, r) =>
      [...row].forEach((L, c) => {
        const x = c * w;
        const y = r * h;
        const corner = Math.round(w * 0.06);
        blit(g, L === 'H' ? 'tile_hole' : 'tile_ice', x, y, w, h);
        if (L === 'F') {
          const crack = (c * 3 + r * 5) % 7;
          if (crack < 2) blit(g, `tile_ice_crack_${'ab'[crack]}`, x, y, w, h);
        }
        if (L === 'G')
          over(
            'goal_flag',
            24,
            32,
            (W) => x + (w - W) / 2,
            (H) => y + h - H - Math.round(h * 0.12),
          );
        if (L === 'S' || L === 'G')
          over(
            `letter_${L.toLowerCase()}`,
            12,
            20,
            () => x + corner,
            () => y + corner,
          );
        g.strokeStyle = 'rgb(180,200,230)';
        g.lineWidth = 1;
        g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
      }),
    );
    const r = (this.s / this.ncol) | 0;
    const c = this.s % this.ncol;
    if (this.desc[r][c] !== 'H')
      over(
        'agent',
        40,
        36,
        (W) => c * w + (w - W) / 2,
        (H) => r * h + (h - H) / 2,
      );
  }
}

/* ---------- CliffWalking ---------- */
export class CliffWalking extends Table {
  constructor({ is_slippery = false } = {}) {
    super(48, 4);
    this.is_slippery = is_slippery;
    this.size = [768, 256];
    this.initial_state_distrib = Array.from({ length: 48 }, (_, s) => +(s === 36));
    const D = [
      [-1, 0],
      [0, 1],
      [1, 0],
      [0, -1],
    ];
    this.P = Array.from({ length: 48 }, (_, s) =>
      D.map((_step, a) =>
        (is_slippery ? [(a + 3) % 4, a, (a + 1) % 4] : [a]).map((b, _i, all) => {
          const r = Math.max(0, Math.min(3, ((s / 12) | 0) + D[b][0]));
          const c = Math.max(0, Math.min(11, (s % 12) + D[b][1]));
          return r === 3 && c > 0 && c < 11
            ? [1 / all.length, 36, -100, false]
            : [1 / all.length, r * 12 + c, -1, r === 3 && c === 11];
        }),
      ),
    );
  }
  draw(g) {
    for (let s = 0; s < 48; s++) {
      const c = s % 12;
      const x = c * 64;
      const y = ((s / 12) | 0) * 64;
      const P = 'cliff_walking/';
      blit(g, P + 'tile_ground', x, y);
      if (s > 36 && s < 47)
        blit(
          g,
          `${P}tile_cliff_${c === 1 ? 'left' : c === 10 ? 'right' : c % 2 ? 'mid_b' : 'mid_a'}`,
          x,
          y,
        );
      if (s === 36) blit(g, P + 'letter_s', x + 8, y + 8);
      if (s === 47) {
        blit(g, P + 'letter_g', x + 8, y + 8);
        blit(g, P + 'goal_flag', x + 28, y + 16);
      }
      if (s === this.s) blit(g, P + 'agent', x + 20, y + 20);
    }
  }
}

/* ---------- Taxi ---------- */
const TAXI_MAP = [
  '+---------+',
  '|R: | : :G|',
  '| : | : : |',
  '| : : : : |',
  '| | : | : |',
  '|Y| : |B: |',
  '+---------+',
];
export class Taxi extends Table {
  constructor({
    is_rainy = false,
    fickle_passenger = false,
    rainy_probability = 0.8,
    fickle_probability = 0.3,
  } = {}) {
    super(500, 6);
    Object.assign(this, {
      desc: TAXI_MAP,
      locs: [
        [0, 0],
        [0, 4],
        [4, 0],
        [4, 3],
      ],
      fickle_passenger,
      fickle_probability,
      fickle_step: false,
      size: [536, 456],
    });
    const side = (1 - rainy_probability) / 2;
    const open = (r, c) => TAXI_MAP[1 + r][c] === ':';
    const at = (r, c) => this._loc(r, c);
    const MOVES = [
      [
        [1, 0],
        [0, 1],
        [0, -1],
      ],
      [
        [-1, 0],
        [0, -1],
        [0, 1],
      ],
      [
        [0, 1],
        [-1, 0],
        [1, 0],
      ],
      [
        [0, -1],
        [1, 0],
        [-1, 0],
      ],
    ];
    const lim = (v) => Math.max(0, Math.min(4, v));
    const slide = (r, c, [dr, dc]) => {
      const R = lim(r + dr);
      const C = lim(c + dc);
      return (dc === 1 && !open(R, 2 * C)) || (dc === -1 && !open(R, 2 * C + 2)) ? [r, c] : [R, C];
    };
    this.P = [];
    const init = Array(500).fill(0);
    for (let s = 0; s < 500; s++) {
      const [r, c, p, d] = this.decode(s);
      const here = at(r, c);
      if (p < 4 && p !== d) init[s] = 1;
      this.P[s] = [0, 1, 2, 3, 4, 5].map((a) => {
        if (a === 4)
          return [
            p < 4 && here === p ? [1, this.encode(r, c, 4, d), -1, false] : [1, s, -10, false],
          ];
        if (a === 5)
          return [
            here === d && p === 4
              ? [1, this.encode(r, c, d, d), 20, true]
              : here >= 0 && p === 4
                ? [1, this.encode(r, c, here, d), -1, false]
                : [1, s, -10, false],
          ];
        const can = [r < 4, r > 0, open(r, 2 * c + 2), open(r, 2 * c)][a];
        const [dr, dc] = MOVES[a][0];
        const goal = can ? [r + dr, c + dc] : [r, c];
        const to = (q) => this.encode(q[0], q[1], p, d);
        if (!is_rainy) return [[1, to(goal), -1, false]];
        return [
          [rainy_probability, to(goal), -1, false],
          ...[1, 2].map((i) => [side, to(can ? slide(r, c, MOVES[a][i]) : [r, c]), -1, false]),
        ];
      });
    }
    const n = init.reduce((x, y) => x + y);
    this.initial_state_distrib = init.map((x) => x / n);
  }
  _loc(r, c) {
    return this.locs.findIndex(([a, b]) => a === r && b === c);
  }
  encode(r, c, p, d) {
    return ((r * 5 + c) * 5 + p) * 4 + d;
  }
  decode(i) {
    return [(i / 100) | 0, ((i / 20) | 0) % 5, ((i / 4) | 0) % 5, i % 4];
  }
  action_mask(s) {
    const [r, c, p] = this.decode(s);
    const here = this._loc(r, c);
    const row = TAXI_MAP[1 + r];
    return Int8Array.of(
      r < 4,
      r > 0,
      c < 4 && row[2 * c + 2] === ':',
      c > 0 && row[2 * c] === ':',
      p < 4 && here === p,
      p === 4 && here >= 0,
    );
  }
  _info(p) {
    return { prob: p, action_mask: this.action_mask(this.s) };
  }
  _begin() {
    this.fickle_step = this.fickle_passenger && this.np_random.random() < this.fickle_probability;
    this._facing = 0;
  }
  _after(s) {
    const [r0, c0, p0, d0] = this.decode(this.s);
    const [r, c, p] = this.decode(s);
    if (!(this.fickle_passenger && this.fickle_step && p0 === 4 && (r !== r0 || c !== c0)))
      return s;
    this.fickle_step = false;
    return this.encode(r, c, p, this.np_random.choice([0, 1, 2, 3].filter((i) => i !== d0)));
  }
  draw(g) {
    const [r, c, p, d] = this.decode(this.s);
    const xy = ([a, b]) => [48 + b * 88, 128 + a * 56];
    g.fillStyle = 'rgb(250,250,246)';
    g.fillRect(0, 0, 536, 456);
    blit(g, 'taxi/background', 0, 80);
    blit(g, 'taxi/house', 403, 36);
    blit(g, 'taxi/marker_destination', ...xy(this.locs[d]));
    if (p < 4) {
      const [x, y] = xy(this.locs[p]);
      blit(g, 'taxi/passenger', x + 35, y + 19);
    }
    if (this.lastaction !== null && this.lastaction < 4) this._facing = this.lastaction;
    const f = this._facing ?? 0;
    const v = f < 2;
    const img = image(`taxi/taxi_${v ? 'v' : 'h'}${p === 4 ? '_full' : ''}`);
    const [x, y] = xy([r, c]);
    if (!img) return;
    const X = x + (v ? 25 : 15);
    const Y = y + (v ? 0 : 9);
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    g.save();
    g.translate(f === 3 ? X + w : X, f === 0 ? Y + h : Y);
    g.scale(f === 3 ? -1 : 1, f === 0 ? -1 : 1);
    g.drawImage(img, 0, 0);
    g.restore();
  }
}

/* ---------- Blackjack ---------- */
const DECK = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 10, 10, 10];
const total = (h) => h.reduce((a, b) => a + b, 0);
const ace = (h) => +(h.includes(1) && total(h) + 10 <= 21);
const sum = (h) => total(h) + 10 * ace(h);
const natural = (h) => h.length === 2 && h.includes(1) && h.includes(10);
const score = (h) => (sum(h) > 21 ? 0 : sum(h));
export class Blackjack extends Env {
  constructor({ natural: bonus = false, sab = false } = {}) {
    super();
    this.natural = bonus;
    this.sab = sab;
    this.metadata = META;
    this.size = [384, 376];
    this.action_space = new Discrete(2);
    this.observation_space = new Tuple([new Discrete(32), new Discrete(11), new Discrete(2)]);
  }
  _card() {
    return this.np_random.choice(DECK);
  }
  _get_obs() {
    return [sum(this.player), this.dealer[0], ace(this.player)];
  }
  step(action) {
    let reward = 0;
    let terminated = false;
    if (action) {
      this.player.push(this._card());
      if (sum(this.player) > 21) {
        terminated = true;
        reward = -1;
      }
    } else {
      terminated = true;
      while (sum(this.dealer) < 17) this.dealer.push(this._card());
      reward = Math.sign(score(this.player) - score(this.dealer));
      if (this.sab && natural(this.player) && !natural(this.dealer)) reward = 1;
      else if (!this.sab && this.natural && natural(this.player) && reward === 1) reward = 1.5;
    }
    return [this._get_obs(), reward, terminated, false, {}];
  }
  reset({ seed = null } = {}) {
    this._seed(seed);
    this.dealer = [this._card(), this._card()];
    this.player = [this._card(), this._card()];
    const v = this.dealer[0];
    const g = this.np_random;
    this.dealer_top_card_suit = g.choice(['C', 'D', 'H', 'S']);
    this.dealer_top_card_value_str =
      v === 1 ? 'A' : v === 10 ? g.choice(['J', 'Q', 'K']) : String(v);
    return [this._get_obs(), {}];
  }
  draw(g) {
    const [mine, theirs, usable] = this._get_obs();
    const P = 'blackjack/';
    const W = (n) => image(P + n)?.naturalWidth ?? 0;
    const mid = (w) => Math.floor(Math.floor((384 - w) / 2) / 4) * 4;
    const digits = (n, size, gap, x, y) => {
      for (const d of String(n)) {
        blit(g, `${P}digit_${size}_${d}`, x, y);
        x += W(`digit_${size}_${d}`) + gap;
      }
    };
    g.fillStyle = 'rgb(196,216,158)';
    g.fillRect(0, 0, 384, 376);
    blit(g, P + 'label_dealer', 40, 32);
    digits(theirs, 'small', 4, 40 + W('label_dealer') + 12, 32);
    blit(g, `${P}card_${this.dealer_top_card_value_str}${this.dealer_top_card_suit}`, 96, 72);
    blit(g, P + 'card_back', 208, 72);
    blit(g, P + 'label_player', 40, 208);
    const n = String(mine).length;
    digits(mine, 'big', 12, mid(n * W('digit_big_0') + (n - 1) * 12), 248);
    if (usable) blit(g, P + 'label_usable_ace', mid(W('label_usable_ace')), 328);
  }
}

/* ---------- What the widgets need ---------- */
const plan = function policy(obs, t, env) {
  // Work out the best move for every square by value iteration, once, then look it up.
  if (policy.env !== env) {
    const { P } = env.unwrapped;
    const V = P.map(() => 0);
    const worth = (o) =>
      o.reduce(
        (value, [p, next, reward, end]) => value + p * (reward + (end ? 0 : 0.999 * V[next])),
        0,
      );
    for (let i = 0; i < 1000; i++) P.forEach((moves, s) => (V[s] = Math.max(...moves.map(worth))));
    policy.env = env;
    policy.best = P.map((moves) => {
      const w = moves.map(worth);
      return w.indexOf(Math.max(...w));
    });
  }
  return policy.best[obs];
};
const DEMOS = {
  Blackjack: function policy([mine, dealer, usableAce]) {
    // Basic strategy: 1 takes a card, 0 stands.
    if (usableAce) return mine < 18 || (mine === 18 && (dealer >= 9 || dealer === 1)) ? 1 : 0;
    if (mine < 12) return 1;
    if (mine === 12) return dealer >= 4 && dealer <= 6 ? 0 : 1;
    return mine < 17 && (dealer >= 7 || dealer === 1) ? 1 : 0;
  },
};
const ARROWS = {
  CliffWalking: [
    ['Up', 'Right', 'Down', 'Left'],
    { ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3 },
  ],
  FrozenLake: [
    ['Left', 'Down', 'Right', 'Up'],
    { ArrowLeft: 0, ArrowDown: 1, ArrowRight: 2, ArrowUp: 3 },
  ],
  Taxi: [
    ['South', 'North', 'East', 'West', 'Pick up', 'Drop off'],
    { ArrowDown: 0, ArrowUp: 1, ArrowRight: 2, ArrowLeft: 3, p: 4, d: 5 },
  ],
  Blackjack: [['Stand', 'Hit'], { s: 0, h: 1 }],
};
const kind = (spec) => Object.keys(ARROWS).find((k) => spec.name.startsWith(k));
const family = {
  name: 'Toy text',
  turnBased: true,
  View: async () => (await import('./canvas-view.js')).CanvasView,
  labels: (env) => ({
    observation:
      kind(env.spec) === 'Blackjack'
        ? [['Hand', ['your total', 'dealer shows', 'usable ace']]]
        : [['State', [kind(env.spec) === 'Taxi' ? 'state number' : 'square']]],
    actions: ARROWS[kind(env.spec)][0],
  }),
  demo: (spec) => DEMOS[spec.name] ?? plan,
  keys: (spec) => ARROWS[kind(spec)][1],
};
for (const [id, C, kwargs, max_episode_steps, reward_threshold] of [
  ['Blackjack-v1', Blackjack, { sab: true, natural: false }],
  ['FrozenLake-v1', FrozenLake, { map_name: '4x4' }, 100, 0.7],
  ['FrozenLake8x8-v1', FrozenLake, { map_name: '8x8' }, 200, 0.85],
  ['CliffWalking-v1', CliffWalking, {}],
  ['CliffWalkingSlippery-v1', CliffWalking, { is_slippery: true }],
  ['Taxi-v4', Taxi, {}, 200, 8],
])
  register({
    id,
    entry_point: (k) => new C(k),
    kwargs,
    max_episode_steps,
    reward_threshold,
    family,
  });
