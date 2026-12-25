# gym-web-ale

Adds Gymnasium's Atari environments to [gym-web](https://www.npmjs.com/package/gym-web), using the Farama Foundation's
[Arcade Learning Environment](https://ale.farama.org) 0.12.0 compiled to WebAssembly. All 352 ids match Python's `ale_py` 0.12.1 exactly.

## Game files

**No games are included.** You need ROMs you are allowed to use, named as ALE names them (`breakout.bin`, `space_invaders.bin`). If you have `ale_py`
installed, they are in its `roms` folder. Putting them on a public site means distributing them, so check that you may.

```html
<gym-env env="ALE/Breakout-v5" roms="/roms/"></gym-env>
<!-- fetched from your site -->
<gym-env env="ALE/Breakout-v5"></gym-env>
<!-- asks the visitor for the file, which stays on their device -->
```

Each file is checked against the exact dump ALE expects.

## In code

```js
import { init, make } from 'gym-web';
import { addRoms } from 'gym-web-ale';

await init('ALE/Breakout-v5', { roms: '/roms/' }); // or: await addRoms(fileInput.files); await init('ALE/Breakout-v5')
const env = make('ALE/Breakout-v5', { obs_type: 'ram', frameskip: 1 });
```

In Node: `await addRoms([['breakout.bin', bytes]])`, then `await init(id, { aleBinary: fs.readFileSync('.../ale.wasm') })`.

`env.unwrapped.ale` is ALE's own interface (`getRAM`, `saveState`, `lives` and so on). Image observations are flat `Uint8Array`s, row by row; the shape is in
`env.observation_space.shape`.

## Playing

With `policy="manual"`: arrow keys and space, together for diagonals and fire. On a phone, press and hold the action buttons. `kwargs='{"frameskip":1}'` gives a smooth 60 frames a second.

## Not available

`continuous` and `sound_obs`, because ALE's WebAssembly build has no analogue input or sound; vector environments.

## Licence

GPL-2.0-only, as ALE is. If you distribute this package as part of something larger, the GPL may apply to the whole. In particular, the Apache 2.0 licence of the
engine in `gym-web-mujoco` is generally considered incompatible with GPL version 2, so take advice before shipping both together. See SOURCE.md for source code.
