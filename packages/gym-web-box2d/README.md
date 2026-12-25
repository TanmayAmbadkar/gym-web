# gym-web-box2d

Adds Gymnasium's Box2D environments to [gym-web](https://www.npmjs.com/package/gym-web): `LunarLander-v3`, `LunarLanderContinuous-v3`, `BipedalWalker-v3`,
`BipedalWalkerHardcore-v3` and `CarRacing-v3`.

```html
<script type="module" src="https://cdn.jsdelivr.net/npm/gym-web@1/src/widget.js"></script>
<script type="module" src="https://cdn.jsdelivr.net/npm/gym-web-box2d@1/src/index.js"></script>
<gym-env env="CarRacing-v3" policy="manual" widgets="view hud controls"></gym-env>
```

```js
import { init, make } from 'gym-web';
import 'gym-web-box2d';
await init('LunarLander-v3'); // in Node: { box2dBinary, rasterBinary } with the two .wasm files
const env = make('LunarLander-v3', { enable_wind: true });
```

Arrow keys drive LunarLander and CarRacing when `policy="manual"`. On a phone, hold the action buttons; for CarRacing pass `kwargs='{"continuous":false}'` to get buttons.

## How it matches Python

54,397 observations, rewards and endings were identical to the last bit, CarRacing's 96 x 96 pictures included. The reference was Gymnasium 1.4.0 with box2d 2.3.10 and
pygame-ce 2.5.8 on x86-64 Linux. Python on another processor or system library can itself differ in the last digits.

- `src/box2d.wasm` is Box2D from the pybox2d 2.3.10 source, which is what Python's `box2d` package compiles.
- `src/raster.wasm` repeats pygame's polygon drawing and image scaling, which make CarRacing's observation.
- LunarLander's exhaust and CarRacing's skid marks do not follow Python's pictures: the exhaust is decorative and skid marks are not drawn. Neither is in any observation.

## Demo controllers

`policy="demo"` lands LunarLander and drives CarRacing well. BipedalWalker uses Gymnasium's own simple example, which falls over in most episodes there too, and
it does not get through Hardcore. Those two are for a trained policy.

## Rebuild

`native/build.sh` needs only clang and lld.

## Licence

MIT for the environments, zlib for Box2D, and LGPL-2.1-or-later for `raster.wasm`, whose source is `native/raster.c`. See `LICENSE` and `licenses/`.
