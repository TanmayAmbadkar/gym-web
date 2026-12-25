import fs from 'fs';
import { createHash } from 'crypto';
import { make, init } from '../../packages/gym-web/src/index.js';
import '../../packages/gym-web-box2d/src/index.js';
const P = 'packages/gym-web-box2d/src/';
await init('LunarLander-v3', {
  box2dBinary: fs.readFileSync(P + 'box2d.wasm'),
  rasterBinary: fs.readFileSync(P + 'raster.wasm'),
});
const ref = JSON.parse(fs.readFileSync('test/parity/ref_box2d.json'));
const H = (o) => createHash('sha256').update(o).digest('hex').slice(0, 16);
const sp = (s) =>
  JSON.stringify(
    s.low ? [[...s.low].slice(0, 40), [...s.high].slice(0, 40), s.shape, s.dtype] : String(s),
  );
let bad = 0;
let steps = 0;
let inexact = 0;
for (const R of ref) {
  const e = make(R.id, R.kw);
  const meta =
    sp(e.action_space) === JSON.stringify(R.act) &&
    sp(e.observation_space) === JSON.stringify(R.obs) &&
    e._max_episode_steps === R.max;
  e.action_space.seed(3);
  let n = 0;
  let exact = 0;
  let worst = 0;
  let rew = 0;
  let act = 0;
  let flags = true;
  const off = [];
  let T = 0;
  R.eps.forEach((E, k) => {
    const [o] = e.reset(E.seed === null ? {} : { seed: E.seed });
    let first = -1;
    const cmp = (mine, r, t) => {
      if (typeof r === 'string') {
        const s = H(mine) === r;
        exact += s;
        if (!s && first < 0) first = t;
      } else {
        let g = 0;
        r.forEach((x, i) => (g = Math.max(g, Math.abs(mine[i] - x) / Math.max(1, Math.abs(x)))));
        worst = Math.max(worst, g);
        exact += g === 0;
        if (g > 0 && first < 0) first = t;
      }
      n++;
    };
    cmp(o, E.o[0], 0);
    for (let t = 0; t < E.a.length; t++) {
      const sampled = k % 2 === 0 || (R.id.startsWith('Car') && k === 2);
      const a = e.action_space.n ? E.a[t][0] : Float32Array.from(E.a[t]);
      if (sampled) {
        const s = e.action_space.sample();
        act = Math.max(
          act,
          ...[].concat(typeof s === 'number' ? s : [...s]).map((x, i) => Math.abs(x - E.a[t][i])),
        );
      }
      const t0 = performance.now();
      const q = e.step(a);
      T += performance.now() - t0;
      cmp(q[0], E.o[t + 1], t + 1);
      rew = Math.max(rew, Math.abs(q[1] - E.r[t]));
      if (+q[2] !== E.d[t][0] || +q[3] !== E.d[t][1] || (q[4].lap_finished ?? null) !== E.lap[t]) {
        flags = false;
        break;
      }
    }
    if (first >= 0) off.push(`${k}:${first}/${E.a.length}`);
  });
  const ok = meta && flags && act === 0 && exact === n && rew === 0;
  bad += !ok;
  steps += n;
  inexact += n - exact;
  console.log(
    ok ? 'ok ' : 'BAD',
    R.id,
    JSON.stringify(R.kw),
    JSON.stringify({
      meta,
      flags,
      act,
      n,
      inexact: n - exact,
      worst,
      rew: +rew.toExponential(1),
      perSec: Math.round((n / T) * 1000),
    }),
    off.slice(0, 8).join(' '),
  );
  e.close();
}
console.log('failures', bad, 'observations', steps, 'not identical', inexact);
process.exitCode = +!!bad;
