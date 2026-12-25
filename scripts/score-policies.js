// Plays every network and writes packages/gym-web-policies/src/scores.js.
//   node scripts/score-policies.js [episodes] [part of an id]
import fs from 'node:fs';
import { init, make, registry } from '../packages/gym-web/src/index.js';
import '../packages/gym-web-box2d/src/index.js';
import '../packages/gym-web-mujoco/src/index.js';
import { ids, load } from '../packages/gym-web-policies/src/index.js';
import { scores } from '../packages/gym-web-policies/src/scores.js';

const read = (path) => fs.readFileSync(new URL(`../packages/${path}`, import.meta.url));
await init('CarRacing-v3', {
  box2dBinary: read('gym-web-box2d/src/box2d.wasm'),
  rasterBinary: read('gym-web-box2d/src/raster.wasm'),
});
await init('Ant-v5', { wasmBinary: read('gym-web-mujoco/src/mujoco.wasm') });

const [, , episodes = '100', only = ''] = process.argv;
for (const id of ids.filter((x) => x.includes(only))) {
  const env = make(id, id === 'Pusher-v4' ? { force: true } : {});
  let policy;
  try {
    policy = await load(id, env);
  } catch (error) {
    console.log(id, error.message);
    continue;
  }
  const returns = [];
  const games = id === 'Blackjack-v1' ? 100_000 : /^(FrozenLake|Taxi)/.test(id) ? 5000 : +episodes;
  for (let k = 0; k < games; k++) {
    let [observation] = env.reset({ seed: 10_000 + k });
    let total = 0;
    for (let t = 0; t < 5000; t++) {
      const action = policy(observation, t);
      const [next, reward, terminated, truncated] = env.step(
        env.action_space.n ? action : Float32Array.from(action),
      );
      observation = next;
      total += reward;
      if (terminated || truncated) break;
    }
    returns.push(total);
  }
  env.close();
  const mean = returns.reduce((a, b) => a + b, 0) / games;
  const min = returns.reduce((a, b) => Math.min(a, b));
  const goal = registry[id].reward_threshold;
  scores[id] = { mean: +mean.toFixed(3), min: +min.toFixed(1), episodes: games };
  const verdict =
    goal === null ? 'no threshold' : `${mean >= goal ? 'solved' : 'BELOW'}, needs ${goal}`;
  console.log(
    id.padEnd(28),
    mean.toFixed(2).padStart(10),
    `lowest ${min.toFixed(1)}`.padEnd(18),
    verdict,
  );
}
const ordered = Object.fromEntries(ids.filter((id) => scores[id]).map((id) => [id, scores[id]]));
fs.writeFileSync(
  new URL('../packages/gym-web-policies/src/scores.js', import.meta.url),
  `// Written by scripts/score-policies.js\nexport const scores = ${JSON.stringify(ordered, null, 2)};\n`,
);
