import fs from 'fs';
import * as gym from '../../packages/gym-web/src/index.js';
import '../../packages/gym-web-mujoco/src/index.js';
const F = (s) => new Float64Array(new Uint8Array(Buffer.from(s, 'base64')).buffer);
const ref = JSON.parse(fs.readFileSync('test/parity/ref_mujoco.json'));
await gym.init('Ant-v5', {
  wasmBinary: fs.readFileSync('packages/gym-web-mujoco/src/mujoco.wasm'),
});
const err = (a, b) => {
  if (a.length !== b.length) return Infinity;
  let m = 0;
  for (let i = 0; i < a.length; i++) {
    if (a[i] === b[i] || (a[i] !== a[i] && b[i] !== b[i])) continue;
    const d = Math.abs(a[i] - b[i]) / Math.max(1, Math.abs(b[i]));
    m = d > m || d !== d ? d : m;
  }
  return m;
};
const flat = (x) => [x].flat(9).map(Number);
const out = [];
let bad = 0;
let T = 0;
let N = 0;
for (const [key, R] of Object.entries(ref)) {
  const env = gym.make(R.id, { ...R.kw, ...(R.id === 'Pusher-v4' ? { force: true } : {}) });
  const u = env.unwrapped;
  const spaces =
    String(env.action_space) === R.act &&
    err(env.action_space.low, F(R.low)) === 0 &&
    err(env.action_space.high, F(R.high)) === 0 &&
    env.observation_space.shape[0] === R.obs[0] &&
    u.dt === R.dt &&
    env.spec.max_episode_steps === R.max &&
    env.metadata.render_fps === R.fps;
  let reset0 = 1;
  let act = 1;
  let one = 0;
  let oneR = 0;
  let flags = 1;
  let keys = 1;
  let infoE = 0;
  let bitO = 0;
  let free = 0;
  let freeFlags = 1;
  const first = [];
  let n = 0;
  let e100 = 0;
  for (const mode of ['sync', 'free'])
    for (const r of R.runs) {
      const O = F(r.O);
      const S = F(r.S);
      const A = F(r.A);
      const RW = F(r.R);
      const no = R.obs[0];
      const na = env.action_space.low.length;
      const ns = S.length / (r.n + 1);
      const { nq, nv } = u.model;
      env.action_space.seed(r.seed + 1);
      const [o] = env.reset({ seed: r.seed });
      if (err(o, O.slice(0, no)) !== 0) reset0 = 0;
      let ff = -1;
      for (let t = 0; t < r.n; t++) {
        const a = env.action_space.sample();
        if (err(a, A.slice(t * na, t * na + na)) !== 0) act = 0;
        if (mode === 'sync') {
          const s = S.subarray(t * ns, t * ns + ns);
          const d = u.data;
          d.time = s[0];
          d.qpos.set(s.subarray(1, 1 + nq));
          d.qvel.set(s.subarray(1 + nq, 1 + nq + nv));
          d.qacc_warmstart.set(s.subarray(1 + nq + nv));
        }
        const t0 = performance.now();
        const [ob, rw, te, tr, inf] = env.step(a);
        T += performance.now() - t0;
        N++;
        const e = err(ob, O.subarray((t + 1) * no, (t + 2) * no));
        if (mode === 'sync') {
          one = Math.max(one, e);
          bitO += e === 0;
          n++;
          oneR = Math.max(oneR, err([rw], [RW[t]]));
          if (+te !== r.D[t][0] || +tr !== r.D[t][1]) flags = 0;
          const K = Object.keys(r.I[t + 1]);
          if (K.sort().join() !== Object.keys(inf).sort().join()) keys = 0;
          else
            for (const k of K)
              infoE = Math.max(
                infoE,
                err(flat(inf[k].length >= 0 ? [...inf[k]] : inf[k]), flat(r.I[t + 1][k])),
              );
        } else {
          if (e > 1e-6 && ff < 0) ff = t;
          if (t === r.n - 1) free = Math.max(free, e);
          if (t < 100) e100 = Math.max(e100, e);
          if (+te !== r.D[t][0] || +tr !== r.D[t][1]) {
            freeFlags = 0;
            break;
          }
        }
      }
      if (mode === 'free') first.push(ff < 0 ? `ok/${r.n}` : `${ff}/${r.n}`);
    }
  if (!(spaces && reset0 && act && flags && keys)) bad++;
  out.push({
    env: key.replace('{}', ''),
    spaces,
    reset0,
    act,
    flags,
    keys,
    step: one.toExponential(1),
    rew: oneR.toExponential(1),
    info: infoE.toExponential(1),
    bit: ((bitO / n) * 100).toFixed(1),
    free: free.toExponential(1),
    e100: e100.toExponential(1),
    freeFlags,
    '>1e-6 at': first.join(' '),
  });
  env.close();
}
console.table(out);
console.log('failures', bad, 'steps/s', ((N / T) * 1000).toFixed(0));
fs.writeFileSync('test/parity/result_mujoco.json', JSON.stringify(out));
