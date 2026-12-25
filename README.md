# gym-web

[Gymnasium](https://gymnasium.farama.org) reinforcement learning environments in the browser, as a `<gym-env>` element with widgets
you switch on and off, and as a library with Gymnasium's own `make` / `reset` / `step`. Not affiliated with the Farama Foundation.

| Package            | Environments                                                                                                                                  | Extra download                         |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| `gym-web`          | CartPole, MountainCar, MountainCarContinuous, Pendulum, Acrobot, Blackjack, FrozenLake, CliffWalking, Taxi                                    | none                                   |
| `gym-web-mujoco`   | Ant, HalfCheetah, Hopper, Humanoid, HumanoidStandup, InvertedPendulum, InvertedDoublePendulum, Pusher, Reacher, Swimmer, Walker2d (v4 and v5) | 6.1 MB engine                          |
| `gym-web-box2d`    | LunarLander, BipedalWalker (each with its second version), CarRacing                                                                          | 115 KB engine                          |
| `gym-web-ale`      | 104 Atari games as `ALE/…-v5`, plus the older v0 and v4 ids                                                                                   | 1.9 MB engine, and your own game files |
| `gym-web-policies` | A neural network for every environment except Atari, with weights written by hand                                                             | none                                   |

## On a page

```html
<script type="module" src="https://cdn.jsdelivr.net/npm/gym-web@1/src/widget.js"></script>
<gym-env env="CartPole-v1" widgets="view hud controls"></gym-env>
```

For MuJoCo, add its script too, in either order:

```html
<script type="module" src="https://cdn.jsdelivr.net/npm/gym-web-mujoco@1/src/index.js"></script>
<gym-env env="Ant-v5"></gym-env>
```

For Atari, add `gym-web-ale` and say where your game files are. No ROMs are included; see that package's README.

```html
<script type="module" src="https://cdn.jsdelivr.net/npm/gym-web-ale@1/src/index.js"></script>
<gym-env env="ALE/Breakout-v5" roms="/roms/"></gym-env>
```

To host it yourself, copy the packages to your site and serve them over HTTP.

## Widgets

| Name          | What it shows                                                                     |
| ------------- | --------------------------------------------------------------------------------- |
| `picker`      | Environment menu. Limit it with `envs="CartPole-v1 Taxi-v4"`                      |
| `view`        | The picture. Drawing code loads only when this is on                              |
| `hud`         | Step, reward and return                                                           |
| `camera`      | Follow and Reset view buttons, for 3D environments                                |
| `controls`    | Play, step, reset, seed and speed                                                 |
| `policy`      | Buttons to change who drives                                                      |
| `code`        | JavaScript policy editor                                                          |
| `network`     | The network that is driving, with its units lighting up. Needs `gym-web-policies` |
| `actions`     | Sliders, or one button per action. Visitors can take over here                    |
| `observation` | Every observation, by name                                                        |
| `reward`      | Reward chart                                                                      |

The default is `view hud controls`. Change it at any time: `el.enable('reward')`, `el.disable('hud')`, `el.widgets = ['view']`.

With `policy="manual"` the visitor plays. Arrow keys work once the element has focus (Taxi: `p` picks up, `d` drops off; Blackjack: `h` hits, `s` stands). LunarLander and CarRacing use the arrows too.
Toy text games wait for each move.

`code` runs what the visitor types with your page's permissions. Do not prefill it from a link or another user. It needs a security policy that allows inline scripts.

## Attributes

| Attribute | Values                                                    | Default         |
| --------- | --------------------------------------------------------- | --------------- |
| `env`     | any registered id                                         | `CartPole-v1`   |
| `policy`  | `demo`, `network`, `random`, `zero`, `manual`, `code`     | `demo`          |
| `seed`    | whole number                                              | random          |
| `speed`   | number, or `max`                                          | `1`             |
| `kwargs`  | JSON of Gymnasium arguments, e.g. `{"is_slippery":false}` |                 |
| `follow`  | `true`, `false`                                           | `true`          |
| `paused`  | present to start paused                                   |                 |
| `roms`    | folder with Atari game files, for `gym-web-ale`           | ask the visitor |
| `loading` | `lazy` waits until the element is near the screen         |                 |

## From script

```js
import { createGym } from 'gym-web/widget';
import 'gym-web-mujoco'; // only for MuJoCo environments

const el = createGym('#demo', {
  env: 'CartPole-v1',
  widgets: ['view', 'reward'],
  policy: (obs, t, env) => (obs[2] > 0 ? 1 : 0), // an action: a whole number, or one number per motor
  theme: { accent: '#e4572e', height: '420px' },
});
el.addEventListener('episode', (e) => console.log(e.detail.return));
```

Events: `ready` (each time an environment has loaded), `needsfile` (an Atari game file is missing), `step`, `episode`, `policyerror`, `error`.
Methods: `play()`, `pause()`, `step(action?)`, `reset(seed?)`, `setPolicy(fn)`.

Style it with CSS variables: `--gym-height`, `--gym-accent`, `--gym-on-accent`, `--gym-bg`, `--gym-panel`, `--gym-ink`, `--gym-muted`, `--gym-line`,
`--gym-negative`, `--gym-radius`, `--gym-font`. Colours follow the page's `color-scheme`. Each widget is also a `::part()` with its own name.

## Without the element

```js
import { init, make } from 'gym-web';
import 'gym-web-mujoco';

const env = make('FrozenLake-v1', { is_slippery: false });
let [obs, info] = env.reset({ seed: 42 });

await init('Ant-v5'); // loads MuJoCo once. In Node: init('Ant-v5', { wasmBinary: fs.readFileSync(...) })
const ant = make('Ant-v5');
```

## Your own environments

```js
import { register, Env, Box, Discrete } from 'gym-web';

class Walk extends Env {
  action_space = new Discrete(2);
  observation_space = new Box(-10, 10, [1], 'float32');
  metadata = { render_modes: [], render_fps: 10 };
  reset({ seed } = {}) {
    this._seed(seed);
    this.x = 0;
    return [Float32Array.of(0), {}];
  }
  step(a) {
    this.x += a ? 1 : -1;
    return [Float32Array.of(this.x), -1, this.x === 5, false, {}];
  }
}
register({ id: 'Walk-v0', entry_point: () => new Walk(), max_episode_steps: 100 });
```

It then works in `<gym-env env="Walk-v0">` too. For a picture, give the class `size = [w, h]` and `draw(ctx)`, and register it with
`family: { View: async () => (await import('gym-web/src/canvas-view.js')).CanvasView }`.

## How closely it matches Python

Tested against Gymnasium 1.4.0 with the same seeds and actions:

- Classic control and toy text: 171,555 of 171,563 observations are bit-identical; the other 8 differ by at most 1.5e-8.
- MuJoCo: at most 4e-12 relative after one step. Long contact-rich episodes diverge through chaos, as Python does from itself after one rounding error.

- Box2D: all 54,397 observations, rewards and endings bit-identical, CarRacing's pictures included.
- Atari: every pixel, reward, life count and frame number identical over 36,860 steps, across all 352 ids.

Not included: `make_vec`, wrappers other than TimeLimit, `ansi` and depth rendering, JAX versions. `Pusher-v4` runs in the element although Python
refuses it on MuJoCo 3 or later; in the library, pass `{ force: true }`.

## Good to know

- A strict content security policy needs `'wasm-unsafe-eval'` for MuJoCo, Box2D and Atari. Full `unsafe-eval` is not needed.
- Vite's dev server needs `optimizeDeps: { exclude: ['gym-web', 'gym-web-mujoco', 'gym-web-box2d', 'gym-web-ale', 'gym-web-policies'] }`.
- Off-screen elements stop simulating. Browsers allow roughly 16 WebGL views at once.

## Demos

Live: https://tanmayambadkar.github.io/gym-web/

`npm install && npm start`, then open http://localhost:8000/site/:

- **Watch**: a network for every built-in environment, drawn live
- **Play**: you against the network, from the same start
- **Train**: evolve a network from random weights in the page
- **Builder**: choose widgets and copy the code
- **Atari** and **Minimal**

`npm run build` gathers them in `dist` for any web server, and `.github/workflows/pages.yml` puts them on GitHub Pages.

## Development

`npm run check` runs the linter, type checks, tests and package checks. See [CONTRIBUTING.md](CONTRIBUTING.md), which also covers the full comparison with Python.

## Licence

MIT for `gym-web`, `gym-web-mujoco`, `gym-web-policies` and most of `gym-web-box2d`, whose drawing module is LGPL-2.1-or-later. Third-party notices are in each package's `licenses` folder. `gym-web-ale` is GPL-2.0-only.
