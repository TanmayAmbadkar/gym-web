// node test/parity/compare_ale.js <folder of ROMs>
import fs from 'fs';
import { createHash } from 'crypto';
import { make, init, registry } from '../../packages/gym-web/src/index.js';
import { addRoms } from '../../packages/gym-web-ale/src/index.js';
const ref = JSON.parse(fs.readFileSync('test/parity/ref_ale.json'));
const dir = process.argv[2];
const H = (o) => createHash('sha256').update(o).digest('hex').slice(0, 16);
await addRoms(
  fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.bin'))
    .map((f) => [f, fs.readFileSync(`${dir}/${f}`)]),
);
await init(ref.ids, { aleBinary: fs.readFileSync('packages/gym-web-ale/src/ale.wasm') });
const mine = Object.keys(registry)
  .filter((k) => registry[k].family.name === 'Atari')
  .sort();
console.log('ids match', mine.join() === [...ref.ids].sort().join(), mine.length);
let bad = 0;
let steps = 0;
let T = 0;
for (const R of ref.runs) {
  const e = make(R.id, R.kw);
  const u = e.unwrapped;
  e.action_space.seed(5);
  const meta =
    String(e.action_space) === R.act &&
    String(e.observation_space) === R.obs &&
    u.get_action_meanings().join() === R.means.join();
  const [o, i] = e.reset({ seed: 11 });
  let k = 0;
  let first = -1;
  const same = (x) => {
    if (H(x) !== R.h[k++] && first < 0) first = k - 1;
  };
  same(o);
  let flags = i.seeds.join() === R.seeds.join();
  let rew = true;
  for (let t = 0; t < R.r.length; t++) {
    const a = e.action_space.sample();
    const t0 = performance.now();
    const q = e.step(a);
    T += performance.now() - t0;
    steps++;
    same(q[0]);
    rew &&= q[1] === R.r[t];
    flags &&=
      +q[2] === R.d[t][0] &&
      +q[3] === R.d[t][1] &&
      [q[4].lives, q[4].episode_frame_number, q[4].frame_number].join() === R.inf[t + 1].join();
    if (q[2] || q[3]) same(e.reset()[0]);
  }
  const ok = meta && flags && rew && first < 0;
  bad += !ok;
  if (!ok)
    console.log(
      'BAD',
      R.id,
      JSON.stringify(R.kw),
      { meta, flags, rew, first },
      meta ? '' : [String(e.observation_space), R.obs, String(e.action_space), R.act],
    );
  e.close();
}
console.log(
  'runs',
  ref.runs.length,
  'failures',
  bad,
  'steps',
  steps,
  'steps/s',
  ((steps / T) * 1000).toFixed(0),
);
process.exitCode = +!!bad;
