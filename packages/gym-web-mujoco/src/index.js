// gym-web-mujoco: adds Gymnasium's 22 MuJoCo environments to gym-web. Load it before or after gym-web.
import { defineEnvs, setEngine } from './envs.js';
import { observation_groups, action_names } from './labels.js';
import { DEMOS, wave } from './demos.js';

const WASM_SIZE = 6143410;
let engine = null;
const watchers = new Set();
async function start({ wasmBinary, wasm = new URL('./mujoco.wasm', import.meta.url) }) {
  if (!wasmBinary) {
    const res = await fetch(wasm);
    if (!res.ok) throw new Error(`The MuJoCo engine did not load (${res.status} for ${wasm})`);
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
    wasmBinary = new Uint8Array(n);
    for (const p of parts) {
      wasmBinary.set(p, o);
      o += p.length;
    }
  }
  const { default: load } = await import('./mujoco.js');
  setEngine(await load({ wasmBinary }));
}
/** One engine for the whole page, however many environments use it. */
export async function ready(options = {}) {
  if (options.onProgress) watchers.add(options.onProgress);
  try {
    await (engine ??= start(options).catch((e) => {
      engine = null;
      throw e;
    }));
  } finally {
    watchers.delete(options.onProgress);
  }
}
const family = {
  name: 'MuJoCo',
  realTime: true,
  ready,
  View: async () => (await import('./renderer.js')).Renderer,
  labels: (env) => ({ observation: observation_groups(env), actions: action_names(env) }),
  demo: (spec) => DEMOS[spec.name] ?? wave,
};
const addon = (core) => defineEnvs(core).forEach((e) => core.register({ ...e, family }));
const hub = (globalThis[Symbol.for('gym-web.addons')] ??= {
  addons: [],
  cores: [],
  add(f) {
    this.addons.push(f);
    this.cores.forEach((c) => f(c));
  },
});
hub.add(addon);
