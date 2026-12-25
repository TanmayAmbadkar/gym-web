// The registry, make(), and the way add-on packages plug in.
import { np_random, generate_state, entropy } from './numpy-random.js';
import * as numpy from './numpy-math.js';
import { Box, Discrete, Tuple } from './spaces.js';

/** Base class: seeding as in gymnasium.Env. */
export class Env {
  _rng = null;
  np_random_seed = null;
  get np_random() {
    if (!this._rng) [this._rng, this.np_random_seed] = np_random();
    return this._rng;
  }
  get unwrapped() {
    return this;
  }
  _seed(seed) {
    if (seed != null) [this._rng, this.np_random_seed] = np_random(seed);
  }
  close() {}
}

export const registry = {};
const listeners = new Set();
/** Called whenever environments are added. Returns a function that stops it. */
export const onRegister = (f) => {
  listeners.add(f);
  return () => listeners.delete(f);
};

/**
 * Add an environment. `family` holds what the widgets need and is optional:
 * { name, ready(options, specs), View() => Promise<class>, labels(env), demo(spec), keys(spec), combo(env, heldKeys), turnBased, realTime }
 * listed: false keeps it out of menus.
 */
export function register({
  id,
  entry_point,
  kwargs = {},
  max_episode_steps = null,
  reward_threshold = null,
  family = {},
  listed = true,
}) {
  const m = /^(.*)-v(\d+)$/.exec(id);
  registry[id] = {
    id,
    name: m ? m[1] : id,
    version: m ? +m[2] : null,
    entry_point,
    kwargs,
    max_episode_steps,
    reward_threshold,
    family,
    listed,
  };
  listeners.forEach((f) => f(id));
}

/** Networks by environment id: each is a function (env) => Promise<policy>. gym-web-policies fills this in. */
export const networks = {};
export function registerNetwork(id, load) {
  networks[id] = load;
  listeners.forEach((f) => f(id));
}

const specOf = (id) => {
  if (registry[id]) return registry[id];
  throw new Error(
    `Environment \`${id}\` doesn't exist.${addonFor(id) ? ` Load the ${addonFor(id)} add-on first.` : ''}`,
  );
};
const ADDONS = {
  'gym-web-mujoco':
    /^(Ant|HalfCheetah|Hopper|Humanoid|HumanoidStandup|InvertedDoublePendulum|InvertedPendulum|Pusher|Reacher|Swimmer|Walker2d)-v[45]$/,
  'gym-web-box2d': /^(LunarLander(Continuous)?|BipedalWalker(Hardcore)?|CarRacing)-v3$/,
  'gym-web-ale': /^ALE\/|^\w+(NoFrameskip|Deterministic)-v\d$/,
};
export const addonFor = (id) => Object.keys(ADDONS).find((k) => ADDONS[k].test(id)) ?? null;

/**
 * Get environments ready: loads the engine they need, once. Built-in ones need nothing.
 * Leave the id out to prepare everything registered. options go to the engine, e.g. { wasmBinary } in Node.
 */
export async function init(id, options = {}) {
  const specs = id == null ? Object.values(registry) : [].concat(id).map(specOf);
  await Promise.all(
    [...new Set(specs.map((s) => s.family))].map((f) =>
      f.ready?.(options, id == null ? [] : specs.filter((s) => s.family === f)),
    ),
  );
}

/** gymnasium.wrappers.TimeLimit with OrderEnforcing, as make() applies them. */
export class TimeLimit {
  constructor(env, max_episode_steps, spec) {
    this.env = env;
    this.spec = spec;
    this._max_episode_steps = max_episode_steps;
    this._elapsed_steps = null;
  }
  get unwrapped() {
    return this.env;
  }
  get action_space() {
    return this.env.action_space;
  }
  get observation_space() {
    return this.env.observation_space;
  }
  get metadata() {
    return this.env.metadata;
  }
  get np_random() {
    return this.env.np_random;
  }
  get np_random_seed() {
    return this.env.np_random_seed;
  }
  reset(options) {
    this._elapsed_steps = 0;
    return this.env.reset(options);
  }
  step(action) {
    if (this._elapsed_steps === null)
      throw new Error('Cannot call env.step() before calling env.reset()');
    if (this.env.action_space instanceof Box) {
      if (!(action instanceof Float32Array || action instanceof Float64Array))
        action = Float32Array.from(action);
    } else if (!this.env.action_space.contains(action))
      throw new Error(`${action} is not an action in ${this.env.action_space}`);
    const r = this.env.step(action);
    if (++this._elapsed_steps >= (this._max_episode_steps ?? Infinity)) r[3] = true;
    return r;
  }
  close() {
    this.env.close();
  }
}

/** gymnasium.make(id, **kwargs): keyword arguments keep their Python names. */
export function make(id, { max_episode_steps, ...kwargs } = {}) {
  const spec = specOf(id);
  return new TimeLimit(
    spec.entry_point({ ...spec.kwargs, ...kwargs }),
    max_episode_steps ?? spec.max_episode_steps,
    spec,
  );
}

/* Add-ons put a function in a page-wide list; every copy of gym-web on the page calls it with this toolkit.
   So add-ons import nothing from here, and scripts may load in any order. */
const KEY = Symbol.for('gym-web.addons');
const core = {
  register,
  registerNetwork,
  Env,
  Box,
  Discrete,
  Tuple,
  np_random,
  generate_state,
  entropy,
  numpy,
  CanvasView: async () => (await import('./canvas-view.js')).CanvasView,
};
const hub = (globalThis[KEY] ??= {
  addons: [],
  cores: [],
  add(f) {
    this.addons.push(f);
    this.cores.forEach((c) => f(c));
  },
});
hub.cores.push(core);
hub.addons.forEach((f) => f(core));
