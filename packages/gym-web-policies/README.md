# gym-web-policies

A neural network for each of [gym-web](https://www.npmjs.com/package/gym-web)'s environments except Atari. The weights were written by hand, or worked out
from the rules of the game. No network was trained. Some master their environment; others only stand up or get part of the way.

```html
<script type="module" src="https://cdn.jsdelivr.net/npm/gym-web@1/src/widget.js"></script>
<script type="module" src="https://cdn.jsdelivr.net/npm/gym-web-policies@1/src/index.js"></script>
<gym-env env="CartPole-v1" policy="network" widgets="view hud network"></gym-env>
```

The `network` widget draws the units as they fire. MuJoCo and Box2D environments also need their own add-on.

```js
import { make } from 'gym-web';
import { load, describe } from 'gym-web-policies';

const env = make('CartPole-v1');
const policy = await load('CartPole-v1', env);
let [observation] = env.reset({ seed: 1 });
for (let t = 0; t < 500; t++) [observation] = env.step(policy(observation, t));

policy.network.summary; // "4 → 2"
policy.network.layers; // the weights
describe('CartPole-v1').score; // { mean: 500, min: 500, episodes: 100 }
```

## Scores

Averages over 100 episodes (more for Blackjack, FrozenLake and Taxi), measured with `node scripts/score-policies.js`. "Needed" is Gymnasium's own threshold. Seeds
are the same on every run. The v4 robots use the same networks as v5 and score about the same, except Walker2d-v4, which falls sooner.

| Environment               | Average | Needed      | Solved | How it works                                                                                     |
| ------------------------- | ------- | ----------- | ------ | ------------------------------------------------------------------------------------------------ |
| CartPole-v1               | 500     | 475         | yes    | One neuron: push towards the way the pole is falling.                                            |
| MountainCar-v0            | -99.60  | -110        | yes    | Pushes right while the speed lies between two curves. Their heights were tuned by random search. |
| MountainCarContinuous-v0  | 91.26   | 90          | yes    | One neuron: push the way the car is moving.                                                      |
| Pendulum-v1               | -137    | not defined |        | Swings until there is just enough energy to reach the top, then holds the pole there.            |
| Acrobot-v1                | -84.76  | -100        | yes    | One neuron: turn the lower link against the swing of the upper one.                              |
| Blackjack-v1              | -0.04   | not defined |        | The usual strategy card in two hidden neurons, one for hands with a usable ace.                  |
| FrozenLake-v1             | 0.74    | 0.7         | yes    | One switch per situation, wired to the worth of each move, worked out from the rules.            |
| FrozenLake8x8-v1          | 0.89    | 0.85        | yes    | One switch per situation, wired to the worth of each move, worked out from the rules.            |
| CliffWalking-v1           | -13.00  | not defined |        | One switch per situation, wired to the worth of each move, worked out from the rules.            |
| CliffWalkingSlippery-v1   | -63.38  | not defined |        | One switch per situation, wired to the worth of each move, worked out from the rules.            |
| Taxi-v4                   | 7.91    | 8           | no     | One switch per situation, wired to the worth of each move, worked out from the rules.            |
| LunarLander-v3            | 255     | 200         | yes    | Gymnasium's landing rule, rewritten as layers of weights.                                        |
| LunarLanderContinuous-v3  | 285     | 200         | yes    | Gymnasium's landing rule, rewritten as layers of weights.                                        |
| BipedalWalker-v3          | 57.45   | 300         | no     | Gymnasium's walking rule as a network with memory. It often trips.                               |
| BipedalWalkerHardcore-v3  | -68.55  | 300         | no     | Gymnasium's walking rule as a network with memory. It often trips.                               |
| CarRacing-v3              | 776     | 900         | no     | Filters find the road in the picture, and the driver steers for the middle of it.                |
| InvertedPendulum-v5       | 1,000   | 950         | yes    | One neuron: push the cart towards the lean.                                                      |
| InvertedDoublePendulum-v5 | 9,360   | 9100        | yes    | One neuron holds up both poles.                                                                  |
| Reacher-v5                | -5.58   | -3.75       | no     | Pulls the fingertip to the target: force times lever arm.                                        |
| Pusher-v5                 | -44.66  | 0           | no     | Reaches for the object and leans on it. It rarely gets it to the goal.                           |
| Swimmer-v5                | 210     | 360         | no     | A two-unit clock sends a wave along the body.                                                    |
| Hopper-v5                 | 1000    | 3800        | no     | Balances in place on its one foot. It does not hop.                                              |
| Walker2d-v5               | 963     | not defined |        | Stands still. It does not walk.                                                                  |
| HalfCheetah-v5            | 2,783   | 4800        | no     | A two-unit clock drives a running gait.                                                          |
| Ant-v5                    | 1,759   | 6000        | no     | A two-unit clock drives a slow trot, and the legs keep the body level.                           |
| Humanoid-v5               | 459     | not defined |        | Holds a standing pose and soon topples. It does not walk.                                        |
| HumanoidStandup-v5        | 138,781 | not defined |        | Folds at the waist to sit up. It does not stand.                                                 |

Taxi's network plays the best possible game, which averages just under the threshold.

Some numbers inside these networks were picked by trying a few values, and MountainCar's curves and the gaits of HalfCheetah and Swimmer came from a random search.

## Write your own

`src/circuit.js` turns a rule into layers of weights. This one is a thermostat with a dead band:

```js
import { build, constant, inputs } from 'gym-web-policies/src/circuit.js';

const [temperature] = inputs(1);
const cold = temperature.times(-1).plus(18);
const hot = temperature.plus(-24);
const network = build(1, [constant(0), cold, hot], { output: 'argmax' }); // 0 wait, 1 heat, 2 cool
network.act([15]); // 1
```

For a network of your own, trained anywhere, pass its layers to `new Network({ layers, output })` and use `(observation) => network.act(observation)` as the policy.
