import { readFileSync } from 'node:fs';
import { init } from '../packages/gym-web/src/index.js';
import '../packages/gym-web-box2d/src/index.js';
import '../packages/gym-web-mujoco/src/index.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url));

/** Loads both physics engines from disk. */
export async function loadEngines() {
  await init('CarRacing-v3', {
    box2dBinary: read('packages/gym-web-box2d/src/box2d.wasm'),
    rasterBinary: read('packages/gym-web-box2d/src/raster.wasm'),
  });
  await init('Ant-v5', { wasmBinary: read('packages/gym-web-mujoco/src/mujoco.wasm') });
}
export const golden = JSON.parse(read('test/fixtures/golden.json'));

/** Plays one episode and returns its total reward. */
export function play(env, policy, seed) {
  let [observation] = env.reset({ seed });
  let total = 0;
  for (let t = 0; ; t++) {
    const action = policy(observation, t);
    const [next, reward, terminated, truncated] = env.step(
      env.action_space.n ? action : Float32Array.from(action),
    );
    observation = next;
    total += reward;
    if (terminated || truncated || t > 5000) return total;
  }
}
