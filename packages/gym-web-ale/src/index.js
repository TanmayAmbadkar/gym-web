// gym-web-ale: adds Gymnasium's Atari environments to gym-web, on the Farama Foundation's ALE 0.12.0 for WebAssembly.
// Environment logic ported from ale_py 0.12.1. SPDX-License-Identifier: GPL-2.0-only
import { GAMES, LEGACY } from './games.js';

const WASM_SIZE = 1882424;
const title = (g) =>
  g
    .split('_')
    .map((w) => w.replace(/(^|\d)([a-z])/g, (_, d, c) => d + c.toUpperCase()))
    .join(''); // Python's str.title()
const byHash = Object.fromEntries(Object.entries(GAMES).map(([g, h]) => [h, g]));

/* ---------- Game files ---------- */
const roms = new Map();
async function gameOf(bytes, name) {
  if (globalThis.crypto?.subtle)
    return (
      byHash[
        [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))]
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('')
      ] ?? null
    );
  const g = name.toLowerCase().replace(/^.*\/|\.bin$/g, ''); // plain-http pages have no hashing; trust the name
  return GAMES[g] ? g : null;
}
/** Add game files: File objects, or [name, bytes] pairs. Returns the games recognised; throws if none is. */
export async function addRoms(files) {
  const found = [];
  for (const f of files) {
    const [name, bytes] = Array.isArray(f)
      ? [f[0], new Uint8Array(f[1])]
      : [f.name, new Uint8Array(await f.arrayBuffer())];
    const g = await gameOf(bytes, name);
    if (g) {
      roms.set(g, bytes);
      found.push(g);
    }
  }
  if (!found.length)
    throw new Error(
      files.length === 1
        ? `${files[0].name ?? files[0][0]} is not a game file ALE recognises.`
        : 'None of those is a game file ALE recognises.',
    );
  return found;
}
async function fetchRom(game, base) {
  const url = new URL(`${game}.bin`, String(base).replace(/\/?$/, '/'));
  const res = await fetch(url).catch(() => null);
  if (!res?.ok) throw new Error(`No game file at ${url}`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  if ((await gameOf(bytes, game)) !== game)
    throw new Error(`${url} is not the ${title(game)} file ALE expects.`);
  roms.set(game, bytes);
}

/* ---------- Engine ---------- */
let ALE = null;
let engine = null;
let romBase = null;
const watchers = new Set();
async function start({ aleBinary, wasm }) {
  let bytes = aleBinary;
  if (!bytes) {
    const url = wasm ?? new URL('./ale.wasm', import.meta.url);
    const res = await fetch(url);
    if (!res.ok) throw new Error(`The Atari emulator did not load (${res.status} for ${url})`);
    const reader = res.body.getReader();
    const parts = [];
    let n = 0;
    let o = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value);
      n += value.length;
      watchers.forEach((f) => f(Math.min(0.99, n / WASM_SIZE)));
    }
    bytes = new Uint8Array(n);
    for (const p of parts) {
      bytes.set(p, o);
      o += p.length;
    }
  }
  const { default: load } = await import('./ale.js');
  const quiet = console.log;
  console.log = (...a) => String(a[0]).startsWith('[ALE]') || quiet(...a); // the engine announces itself
  try {
    ALE = await load({ wasmBinary: bytes, print() {}, printErr() {} });
  } finally {
    console.log = quiet;
  }
  try {
    ALE.FS.mkdir('/roms');
  } catch {
    /* already there */
  }
}
/** options: roms (folder address holding breakout.bin and so on), aleBinary (the engine's bytes, for Node) */
export async function ready(options = {}, specs = []) {
  if (options.roms) romBase = options.roms;
  if (options.onProgress) watchers.add(options.onProgress);
  try {
    await (engine ??= start(options).catch((e) => {
      engine = null;
      throw e;
    }));
  } finally {
    watchers.delete(options.onProgress);
  }
  for (const {
    kwargs: { game },
  } of specs) {
    if (roms.has(game)) continue;
    let why = `${title(game)} needs its game file.`;
    if (romBase)
      try {
        await fetchRom(game, romBase);
        continue;
      } catch (e) {
        why = e.message;
      }
    throw Object.assign(new Error(why), {
      askFile: {
        label: `Choose ${game}.bin`,
        take: async (files) => {
          const got = await addRoms(files);
          if (!got.includes(game))
            throw new Error(`That is ${got.map(title).join(', ')}, not ${title(game)}.`);
        },
      },
    });
  }
}

/* ---------- The environment ---------- */
const ACTIONS = [
  'NOOP',
  'FIRE',
  'UP',
  'RIGHT',
  'LEFT',
  'DOWN',
  'UPRIGHT',
  'UPLEFT',
  'DOWNRIGHT',
  'DOWNLEFT',
  'UPFIRE',
  'RIGHTFIRE',
  'LEFTFIRE',
  'DOWNFIRE',
  'UPRIGHTFIRE',
  'UPLEFTFIRE',
  'DOWNRIGHTFIRE',
  'DOWNLEFTFIRE',
];
const LABELS = {
  NOOP: 'Nothing',
  FIRE: 'Fire',
  UP: 'Up',
  RIGHT: 'Right',
  LEFT: 'Left',
  DOWN: 'Down',
  UPRIGHT: 'Up right',
  UPLEFT: 'Up left',
  DOWNRIGHT: 'Down right',
  DOWNLEFT: 'Down left',
};
const label = (a) => LABELS[a] ?? `${LABELS[a.slice(0, -4)]} + fire`;

const addon = ({ register, Env, Box, Discrete, np_random, generate_state, entropy }) => {
  class AtariEnv extends Env {
    constructor(o) {
      super();
      o = {
        mode: null,
        difficulty: null,
        obs_type: 'rgb',
        frameskip: 4,
        repeat_action_probability: 0.25,
        full_action_space: false,
        max_num_frames_per_episode: null,
        ...o,
      };
      if (!['rgb', 'grayscale', 'ram'].includes(o.obs_type))
        throw new Error(`Invalid observation type: ${o.obs_type}. Expecting: rgb, grayscale, ram.`);
      if (o.continuous || o.sound_obs)
        throw new Error(
          'continuous and sound_obs are not available: the WebAssembly build of ALE has no analogue input or sound output.',
        );
      const f = o.frameskip;
      if (
        Array.isArray(f)
          ? f.length !== 2 || f[0] >= f[1] || f[0] <= 0
          : !Number.isInteger(f) || f <= 0
      )
        throw new Error(`Invalid frameskip of ${f}: use a positive whole number, or [low, high].`);
      if (!ALE || !roms.has(o.game))
        throw new Error(
          `Call await init(id) before make(id)${ALE ? `, with a game file for ${title(o.game)}` : ''}.`,
        );
      this._o = o;
      this.metadata = { render_modes: ['human', 'rgb_array'], render_fps: 30 };
      this.ale = new ALE.ALEInterface();
      this.ale.setFloat('repeat_action_probability', o.repeat_action_probability);
      if (o.max_num_frames_per_episode !== null)
        this.ale.setInt('max_num_frames_per_episode', o.max_num_frames_per_episode);
      this.seed_game(null);
      this.load_game();
      this._action_set = [
        ...(o.full_action_space ? this.ale.getLegalActionSet() : this.ale.getMinimalActionSet()),
      ];
      this.action_space = new Discrete(this._action_set.length);
      const h = this.ale.getScreenHeight();
      const w = this.ale.getScreenWidth();
      this.size = [w, h];
      this.observation_space = new Box(
        0,
        255,
        o.obs_type === 'ram' ? [128] : o.obs_type === 'rgb' ? [h, w, 3] : [h, w],
        'uint8',
      );
    }
    /** Seconds of console time per step. */
    get dt() {
      const f = this._o.frameskip;
      return (Array.isArray(f) ? (f[0] + f[1] - 1) / 2 : f) / 60;
    }
    seed_game(seed) {
      const [np_seed, ale_seed] = generate_state(seed ?? entropy(), 2);
      this._rng = np_random(np_seed)[0];
      this.ale.setInt('random_seed', ale_seed | 0);
      return [np_seed, ale_seed];
    }
    load_game() {
      const { game, mode, difficulty } = this._o;
      const path = `/roms/${game}.bin`;
      ALE.FS.writeFile(path, roms.get(game));
      this.ale.loadROM(path);
      if (mode !== null) this.ale.setMode(mode);
      if (difficulty !== null) this.ale.setDifficulty(difficulty);
    }
    reset({ seed = null } = {}) {
      let seeds = null;
      if (seed != null) {
        this.np_random_seed = seed;
        seeds = this.seed_game(seed);
        this.load_game();
      }
      this.ale.resetGame();
      const info = this._get_info();
      if (seeds) info.seeds = seeds;
      return [this._get_obs(), info];
    }
    step(action) {
      const f = this._o.frameskip;
      const n = Array.isArray(f) ? f[0] + this.np_random.integers(f[1] - f[0]) : f;
      const a = this._action_set[action];
      let reward = 0;
      for (let i = 0; i < n; i++) reward += this.ale.act(a);
      const truncated = this.ale.gameTruncated();
      return [
        this._get_obs(),
        reward,
        this.ale.gameOver() && !truncated,
        truncated,
        this._get_info(),
      ];
    }
    // The engine returns views into its own memory, so copy.
    _get_obs() {
      const t = this._o.obs_type;
      return Uint8Array.from(
        t === 'ram'
          ? this.ale.getRAM()
          : t === 'rgb'
            ? this.ale.getScreenRGB()
            : this.ale.getScreenGrayscale(),
      );
    }
    _get_info() {
      return {
        lives: this.ale.lives(),
        episode_frame_number: this.ale.getEpisodeFrameNumber(),
        frame_number: this.ale.getFrameNumber(),
      };
    }
    get_action_meanings() {
      return this._action_set.map((a) => ACTIONS[a]);
    }
    draw(g) {
      const [w, h] = this.size;
      const s = this.ale.getScreenRGB();
      const c = (this._canvas ??= Object.assign(document.createElement('canvas'), {
        width: w,
        height: h,
      }));
      const x = c.getContext('2d');
      const d = x.createImageData(w, h);
      for (let i = 0; i < w * h; i++) {
        d.data[4 * i] = s[3 * i];
        d.data[4 * i + 1] = s[3 * i + 1];
        d.data[4 * i + 2] = s[3 * i + 2];
        d.data[4 * i + 3] = 255;
      }
      x.putImageData(d, 0, 0);
      g.drawImage(c, 0, 0);
    }
    close() {
      this.ale?.delete();
      this.ale = null;
    }
  }

  const DEMOS = {
    breakout: function policy(obs, t, env) {
      // Read the console's memory: byte 99 is the ball's x, 72 the paddle's, 101 the ball's height.
      const { ale } = env.unwrapped;
      const ram = ale.getRAM();
      const names = env.unwrapped.get_action_meanings();
      if (ram[101] === 0) return names.indexOf('FIRE');
      const gap = ram[99] - ram[72] - 8;
      return names.indexOf(gap > 3 ? 'RIGHT' : gap < -3 ? 'LEFT' : 'NOOP');
    },
    pong: function policy(obs, t, env) {
      // Read the console's memory: byte 54 is the ball's height, 51 the paddle's.
      const { ale } = env.unwrapped;
      const ram = ale.getRAM();
      const names = env.unwrapped.get_action_meanings();
      const gap = ram[54] - ram[51] - 8;
      return names.indexOf(
        ram[54] === 0 || Math.abs(gap) < 3 ? 'NOOP' : gap > 0 ? 'LEFT' : 'RIGHT',
      );
    },
    freeway: function policy(obs, t, env) {
      // Just keep walking.
      return env.unwrapped.get_action_meanings().indexOf('UP');
    },
  };
  const random = function policy(obs, t, env) {
    // No tuned demo for this game: random moves.
    return env.action_space.sample();
  };
  const KEYS = {
    ArrowUp: 'UP',
    ArrowDown: 'DOWN',
    ArrowLeft: 'LEFT',
    ArrowRight: 'RIGHT',
    ' ': 'FIRE',
  };
  const family = {
    name: 'Atari',
    realTime: true,
    ready,
    View: async () => (await import('./view.js')).AtariView,
    demo: (spec) => DEMOS[spec.kwargs.game] ?? random,
    labels: (env) => ({
      observation: [
        [
          env.unwrapped._o.obs_type === 'ram' ? 'Memory' : 'Screen',
          Array.from({ length: 128 }, (_, i) => `byte ${i}`),
        ],
      ],
      actions: env.unwrapped.get_action_meanings().map(label),
    }),
    /** The action for the keys held, dropping parts this game has no action for. Null if the key means nothing here. */
    combo(env, held, key) {
      if (!KEYS[key]) return null;
      const on = (k) => held.has(k);
      const names = env.unwrapped.get_action_meanings();
      const v = on('ArrowUp') ? 'UP' : on('ArrowDown') ? 'DOWN' : '';
      const h = on('ArrowLeft') ? 'LEFT' : on('ArrowRight') ? 'RIGHT' : '';
      const f = on(' ') ? 'FIRE' : '';
      for (const a of [v + h + f, h + f, v + f, v + h, h, v, f])
        if (a && names.includes(a)) return names.indexOf(a);
      return 0;
    },
  };
  const add = (id, kwargs, listed) =>
    register({
      id,
      kwargs: { full_action_space: false, max_num_frames_per_episode: 108000, ...kwargs },
      entry_point: (k) => new AtariEnv(k),
      family,
      listed,
    });
  for (const game of Object.keys(GAMES))
    if (!['combat', 'joust', 'maze_craze', 'warlords'].includes(game))
      add(`ALE/${title(game)}-v5`, { game, repeat_action_probability: 0.25, frameskip: 4 }, true);
  for (const game of LEGACY)
    for (const [suffix, frameskip] of [
      ['', [2, 5]],
      ['NoFrameskip', 1],
    ])
      for (const [v, repeat_action_probability] of [
        ['v0', 0.25],
        ['v4', 0],
      ])
        add(`${title(game)}${suffix}-${v}`, { game, repeat_action_probability, frameskip }, false);
};
const hub = (globalThis[Symbol.for('gym-web.addons')] ??= {
  addons: [],
  cores: [],
  add(f) {
    this.addons.push(f);
    this.cores.forEach((c) => f(c));
  },
});
hub.add(addon);
