<h1 align="center">gym-web</h1>

<p align="center">
  <b>Gymnasium's reinforcement learning environments, running in the browser.</b><br />
  The same observations, actions, rewards and physics as Python. No server and no install.
</p>

<p align="center">
  <a href="https://github.com/TanmayAmbadkar/gym-web/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/TanmayAmbadkar/gym-web/actions/workflows/ci.yml/badge.svg" /></a>
  <a href="https://www.npmjs.com/package/gym-web"><img alt="npm" src="https://img.shields.io/npm/v/gym-web" /></a>
  <a href="#licence"><img alt="Licence: MIT" src="https://img.shields.io/badge/licence-MIT-blue" /></a>
</p>

<p align="center">
  <a href="https://tanmayambadkar.github.io/gym-web/"><b>Live demo</b></a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#environments">Environments</a> ·
  <a href="packages/gym-web/README.md">Reference</a> ·
  <a href="CONTRIBUTING.md">Contributing</a>
</p>

<p align="center">
  <a href="https://tanmayambadkar.github.io/gym-web/watch.html"><img alt="Eight environments playing at once: HalfCheetah, LunarLander, CartPole, Ant, Taxi, CarRacing, BipedalWalker and MountainCar" src="docs/gym-web.gif" width="960" /></a>
</p>

Showing someone a reinforcement learning agent usually means a video, or asking them to set up Python. With gym-web the
environment itself runs on your page. Readers can watch your policy, reset it, change the seed or take the controls.

Use it for paper pages, course notes, blog posts and policy demos, or as a plain JavaScript library with Gymnasium's own `make`,
`reset` and `step`.

## Quick start

One script and one tag put a live environment on any page:

```html
<script type="module" src="https://cdn.jsdelivr.net/npm/gym-web@1/src/widget.js"></script>

<gym-env env="CartPole-v1"></gym-env>
```

Or use it as a library, in the browser or Node:

```sh
npm install gym-web
```

```js
import { make } from 'gym-web';

const env = make('CartPole-v1');
let [observation, info] = env.reset({ seed: 42 });

for (let t = 0; t < 500; t++) {
  const action = env.action_space.sample();
  const [next, reward, terminated, truncated] = env.step(action);
  observation = next;
  if (terminated || truncated) [observation, info] = env.reset();
}
```

Not sure which options you want? The [builder](https://tanmayambadkar.github.io/gym-web/builder.html) lets you pick an environment
and its widgets, then writes the code.

## Why gym-web

- **It matches Python.** The same seed and actions give the same episode, down to NumPy's random numbers. [See the numbers.](#accuracy)
- **It covers Gymnasium.** Classic control, toy text, Box2D and MuJoCo, plus 104 Atari games.
- **You choose what shows.** Eleven widgets, from the picture alone to a full panel with charts, sliders and a code editor.
- **You load only what you use.** The core has no dependencies, and each physics engine is a separate add-on.
- **It works anywhere.** A standard custom element for plain HTML, React, Vue or a static site, with TypeScript types included.

## Environments

| Package            | Environments                                                                                                                                  | Engine size |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| `gym-web`          | CartPole, MountainCar, MountainCarContinuous, Pendulum, Acrobot, Blackjack, FrozenLake, CliffWalking, Taxi                                    | none        |
| `gym-web-box2d`    | LunarLander, LunarLanderContinuous, BipedalWalker, BipedalWalkerHardcore, CarRacing                                                           | 115 KB      |
| `gym-web-mujoco`   | Ant, HalfCheetah, Hopper, Humanoid, HumanoidStandup, InvertedPendulum, InvertedDoublePendulum, Pusher, Reacher, Swimmer, Walker2d (v4 and v5) | 6.1 MB      |
| `gym-web-ale`      | 104 Atari games. [Bring your own ROMs](packages/gym-web-ale/README.md)                                                                        | 1.9 MB      |
| `gym-web-policies` | Hand-written neural networks that play all of the above except Atari                                                                          | none        |

Add-ons are one more script, in any order:

```html
<script type="module" src="https://cdn.jsdelivr.net/npm/gym-web@1/src/widget.js"></script>
<script type="module" src="https://cdn.jsdelivr.net/npm/gym-web-mujoco@1/src/index.js"></script>

<gym-env env="Ant-v5"></gym-env>
```

## Widgets

Name the ones you want, in HTML or from script:

```html
<gym-env env="LunarLander-v3" widgets="view hud controls reward"></gym-env>
```

```js
const el = document.querySelector('gym-env');
el.enable('observation');
el.disable('hud');
```

`view` `hud` `controls` `picker` `camera` `policy` `actions` `observation` `reward` `network` `code`

Set `policy="manual"` and your visitors play, by keyboard or touch. Colours, fonts and sizes are CSS variables, such as `--gym-accent`
and `--gym-height`.

The [reference](packages/gym-web/README.md#widgets) covers every widget, attribute, event and method.

<p align="center">
  <img width="640" alt="LunarLander with its score, controls, policy buttons, network, observations and reward chart" src="docs/widgets.png" />
</p>

## Show your own policy

A policy is any function from an observation to an action:

```js
import { createGym } from 'gym-web/widget';

createGym('#demo', {
  env: 'CartPole-v1',
  widgets: ['view', 'hud', 'reward'],
  policy: (observation) => (observation[2] + observation[3] > 0 ? 1 : 0),
});
```

To run a network you trained in PyTorch, export its weights as JSON:

```python
layers = [m for m in model if isinstance(m, torch.nn.Linear)]
json.dump(
    [{"weights": m.weight.T.flatten().tolist(), "bias": m.bias.tolist()} for m in layers],
    open("policy.json", "w"),
)
```

Then load them on the page. This is for an `nn.Sequential` with `Tanh` between its layers and one output per action:

```js
import { createGym } from 'gym-web/widget';
import { Network } from 'gym-web-policies';

const saved = await (await fetch('policy.json')).json();
const network = new Network({
  layers: saved.map(({ weights, bias }, i) => ({
    inputs: weights.length / bias.length,
    outputs: bias.length,
    weights,
    bias,
    activation: i < saved.length - 1 ? 'tanh' : 'linear',
  })),
  output: 'argmax', // or { low: [-1, -1], high: [1, 1] } for continuous actions
});

const policy = (observation) => network.act(observation);
policy.network = network; // lets the network widget draw it
createGym('#demo', { env: 'CartPole-v1', widgets: ['view', 'network'], policy });
```

If you trained with normalised observations, apply the same normalisation first.

## Demos

|                                                                      |                                                                       |
| -------------------------------------------------------------------- | --------------------------------------------------------------------- |
| [**Watch**](https://tanmayambadkar.github.io/gym-web/watch.html)     | A neural network playing each environment, with its units lighting up |
| [**Play**](https://tanmayambadkar.github.io/gym-web/play.html)       | You against the network, from the same start                          |
| [**Train**](https://tanmayambadkar.github.io/gym-web/train.html)     | Evolve a network from random weights, in the page                     |
| [**Builder**](https://tanmayambadkar.github.io/gym-web/builder.html) | Choose widgets and copy the code                                      |
| [**Atari**](https://tanmayambadkar.github.io/gym-web/atari.html)     | 104 games, with your own game files                                   |

The networks' weights were written by hand, not trained. Some solve their environment and others only stand up;
[their scores](packages/gym-web-policies/README.md#scores) are listed.

## Accuracy

Each environment was compared with Python Gymnasium 1.4.0, using the same seeds and actions:

| Family                       | Result                                                                                     |
| ---------------------------- | ------------------------------------------------------------------------------------------ |
| Classic control and toy text | 171,555 of 171,563 observations are identical to the last bit. The rest differ by ≤ 1.5e-8 |
| Box2D                        | All 54,397 observations, rewards and endings identical, including CarRacing's images       |
| Atari                        | Every pixel and reward identical over 36,860 steps, across all 352 ids                     |
| MuJoCo                       | Within 4e-12 (relative) after one step                                                     |

Long MuJoCo runs with many contacts do drift apart. That is chaos at work: Python drifts from itself in the same way after a single
rounding error. You can [run the comparison yourself](CONTRIBUTING.md#comparing-with-python).

Vectorised environments, wrappers other than the time limit, and the JAX versions are not included.

## Contributing

Bug reports and pull requests are welcome, especially any difference you find from Python.

```sh
git clone https://github.com/TanmayAmbadkar/gym-web.git
cd gym-web
npm install
npm start        # demos at http://localhost:8000/site/
npm run check    # lint, types, tests and package checks
```

[CONTRIBUTING.md](CONTRIBUTING.md) explains the layout and the rules.

## Citing

```bibtex
@software{ambadkar_gym_web,
  author = {Ambadkar, Tanmay},
  title  = {gym-web: Gymnasium environments in the browser},
  year   = {2026},
  url    = {https://github.com/TanmayAmbadkar/gym-web}
}
```

## Thanks

gym-web is built on the work of [Gymnasium](https://gymnasium.farama.org), [MuJoCo](https://mujoco.org),
[Box2D](https://box2d.org) and [pybox2d](https://github.com/pybox2d/pybox2d), the
[Arcade Learning Environment](https://github.com/Farama-Foundation/Arcade-Learning-Environment),
[pygame-ce](https://pyga.me) and [three.js](https://threejs.org). It is an independent project, not affiliated with the Farama Foundation.

## Licence

[MIT](LICENSE), with two exceptions: `gym-web-ale` is GPL-2.0-only, because the emulator it uses is, and one drawing module in
`gym-web-box2d` is LGPL-2.1-or-later. Third-party notices are in each package.
