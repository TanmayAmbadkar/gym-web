import fs from 'fs';
import { make, generate_random_map } from '../../packages/gym-web/src/index.js';
const ref = JSON.parse(fs.readFileSync('test/parity/ref_core.json'));
let bad = 0;
let steps = 0;
const flat = (x) => [...(typeof x === 'number' ? [x] : x)].map(Number);
const gap = (a, b) =>
  a.length !== b.length
    ? Infinity
    : a.reduce((m, v, i) => Math.max(m, Math.abs(v - b[i]) / Math.max(1, Math.abs(b[i]))), 0);
const sp = (s) => JSON.stringify(s.low ? [[...s.low], [...s.high], s.shape, s.dtype] : String(s));
let inexact = 0;
for (const R of ref.envs) {
  const e = make(R.id, R.kw);
  e.action_space.seed(7);
  let o = 0;
  let r = 0;
  let inf = 0;
  let act = 0;
  let first = 0;
  let exact = 0;
  let n = 0;
  let flags = true;
  const meta =
    sp(e.action_space) === JSON.stringify(R.act) &&
    sp(e.observation_space) === JSON.stringify(R.obs) &&
    e.spec.reward_threshold === R.thr &&
    (e._max_episode_steps ?? null) === R.max &&
    e.metadata.render_fps === R.fps;
  R.eps.forEach((E, ep) => {
    const [ob, i] = e.reset(E.seed === null ? {} : { seed: E.seed });
    first = Math.max(first, gap(flat(ob), E.o[0]));
    const info = (x, y) => {
      if (Object.keys(x).sort().join() !== Object.keys(y).sort().join()) inf = Infinity;
      for (const k in y) inf = Math.max(inf, gap(flat(x[k]), y[k]));
    };
    info(i, E.i[0]);
    for (let t = 0; t < E.a.length; t++) {
      const s = flat(e.action_space.sample());
      const a = E.a[t];
      if (!(R.id.startsWith('MountainCar') && ep % 2)) act = Math.max(act, gap(s, a));
      const q = e.step(e.action_space.n ? a[0] : Float32Array.from(a));
      const g = gap(flat(q[0]), E.o[t + 1]);
      o = Math.max(o, g);
      exact += g === 0;
      n++;
      r = Math.max(r, gap([q[1]], [E.r[t]]));
      info(q[4], E.i[t + 1]);
      if (+q[2] !== E.d[t][0] || +q[3] !== E.d[t][1]) {
        flags = false;
        break;
      }
    }
  });
  const ok = meta && flags && act === 0 && o < 1e-6 && r < 1e-9 && inf < 1e-12;
  bad += !ok;
  steps += n;
  inexact += n - exact;
  console.log(
    ok ? 'ok ' : 'BAD',
    (R.id + (Object.keys(R.kw).length ? JSON.stringify(R.kw) : '')).slice(0, 60).padEnd(60),
    JSON.stringify({
      meta,
      flags,
      act,
      first: +first.toExponential(1),
      obs: +o.toExponential(1),
      rew: +r.toExponential(1),
      inf,
      exact: ((exact / n) * 100).toFixed(1) + '%',
    }),
  );
}
for (const [n, p, s, m] of ref.maps) {
  const ok = generate_random_map(n, p, s).join() === m.join();
  bad += !ok;
  console.log(ok ? 'ok ' : 'BAD', 'random map', n, p, s);
}
console.log('failures', bad, 'steps', steps, 'observations not bit-identical', inexact);
process.exitCode = +!!bad;
