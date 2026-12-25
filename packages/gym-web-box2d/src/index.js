// gym-web-box2d: adds Gymnasium's Box2D environments to gym-web. Load it before or after gym-web.
import { defineEnvs } from './envs.js';
import { ready } from './engine.js';
import { DEMOS } from './demos.js';
export { ready };

const LABELS = {
  LunarLander: [
    ['Lander', ['x', 'y', 'x velocity', 'y velocity', 'angle', 'spin']],
    ['Legs on the ground', ['left', 'right']],
  ],
  BipedalWalker: [
    ['Hull', ['angle', 'spin', 'x velocity', 'y velocity']],
    ['Leg 1', ['hip angle', 'hip speed', 'knee angle', 'knee speed', 'on the ground']],
    ['Leg 2', ['hip angle', 'hip speed', 'knee angle', 'knee speed', 'on the ground']],
    ['Lidar', Array.from({ length: 10 }, (_, i) => `ray ${i + 1}`)],
  ],
  CarRacing: [['Screen', []]],
};
const kind = (spec) =>
  ['LunarLander', 'BipedalWalker', 'CarRacing'].find((k) => spec.name.startsWith(k));
const actions = (env) =>
  ({
    LunarLander: env.action_space.n
      ? ['Nothing', 'Left engine', 'Main engine', 'Right engine']
      : ['Main engine', 'Side engines'],
    BipedalWalker: ['Hip 1', 'Knee 1', 'Hip 2', 'Knee 2'],
    CarRacing: env.action_space.n
      ? ['Nothing', 'Right', 'Left', 'Gas', 'Brake']
      : ['Steer', 'Gas', 'Brake'],
  })[kind(env.spec)];
const family = {
  name: 'Box2D',
  realTime: true,
  ready,
  labels: (env) => ({ observation: LABELS[kind(env.spec)], actions: actions(env) }),
  demo: (spec) => DEMOS[kind(spec)],
  /** The action for the arrow keys held: a number, or a list for continuous controls */
  combo(env, held, key) {
    if (!/^Arrow/.test(key)) return null;
    const [u, d, l, r] = ['Up', 'Down', 'Left', 'Right'].map((k) => held.has('Arrow' + k));
    const side = r - l;
    const k = kind(env.spec);
    if (k === 'LunarLander')
      return env.action_space.n ? (u ? 2 : side ? side + 2 : 0) : [u ? 1 : -1, side];
    if (k === 'CarRacing')
      return env.action_space.n
        ? side
          ? side > 0
            ? 1
            : 2
          : u
            ? 3
            : d
              ? 4
              : 0
        : [side, +u, d ? 0.8 : 0];
    return null;
  },
};
const addon = (core) => {
  const E = defineEnvs(core);
  family.View = core.CanvasView;
  for (const [id, C, kwargs, max_episode_steps, reward_threshold] of [
    ['LunarLander-v3', 'LunarLander', {}, 1000, 200],
    ['LunarLanderContinuous-v3', 'LunarLander', { continuous: true }, 1000, 200],
    ['BipedalWalker-v3', 'BipedalWalker', {}, 1600, 300],
    ['BipedalWalkerHardcore-v3', 'BipedalWalker', { hardcore: true }, 2000, 300],
    ['CarRacing-v3', 'CarRacing', {}, 1000, 900],
  ])
    core.register({
      id,
      kwargs,
      entry_point: (k) => new E[C](k),
      max_episode_steps,
      reward_threshold,
      family,
    });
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
