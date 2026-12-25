// Not run: it only has to pass the type checker, as a user's code would.
import { init, make, register, Env, Box, Discrete } from 'gym-web';
import { createGym, type Widget } from 'gym-web/widget';
import { ready as readyMujoco } from 'gym-web-mujoco';
import { ready as readyBox2d } from 'gym-web-box2d';
import 'gym-web-ale';
import { describe, load, Network } from 'gym-web-policies';

await init('CartPole-v1');
const env = make('CartPole-v1', { max_episode_steps: 100 });
const [observation] = env.reset({ seed: 1 });
const policy = await load('CartPole-v1', env);
const [, reward, terminated] = env.step(policy(observation, 0));
const total: number = reward + (terminated ? 1 : 0);

class Mine extends Env {
  action_space = new Discrete(2);
  observation_space = new Box(-1, 1, [1], 'float32');
}
register({ id: 'Mine-v0', entry_point: () => new Mine() });

const widgets: Widget[] = ['view', 'network'];
const element = createGym('#demo', { env: 'CartPole-v1', widgets, policy: 'network' });
element.setPolicy((x) => (x[2] > 0 ? 1 : 0));
document.querySelector('gym-env')?.enable('reward');

const network: Network = policy.network;
console.log(total, network.summary, describe('CartPole-v1').score?.mean);
await Promise.all([readyMujoco(), readyBox2d()]);

// @ts-expect-error a widget that does not exist
element.enable('nope');
