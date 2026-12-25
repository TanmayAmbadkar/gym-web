# Contributing

You need Node 22 or later.

```sh
npm install
npm start         # the demos, at http://localhost:8000/site/
npm run check     # everything CI runs: lint, types, tests, package checks
npm run format    # fixes style
```

## Where things are

| Folder                      | What it holds                                                       |
| --------------------------- | ------------------------------------------------------------------- |
| `packages/gym-web`          | `make`, spaces, NumPy's random numbers, the element and its widgets |
| `packages/gym-web-mujoco`   | The MuJoCo environments and their 3D view                           |
| `packages/gym-web-box2d`    | The Box2D environments; C++ and C sources in `native`               |
| `packages/gym-web-ale`      | Atari (GPL-2.0)                                                     |
| `packages/gym-web-policies` | The neural networks                                                 |
| `site`                      | Demo pages                                                          |
| `test`                      | Tests, and `test/parity` for full comparisons with Python           |

The packages are plain ES modules. There is no build step: what is in `src` is what is published.

## Rules

- **Match Python.** Environments follow Gymnasium's source line by line, including the order of floating-point operations, so
  results agree to the last digit. Keep Python's names for arguments and `info` keys.
- **No dependencies at run time**, and no `eval` or `new Function`, so the packages work under a strict security policy.
- **Add-ons import nothing from `gym-web`.** They receive what they need through the shared hub, so load order doesn't matter.
- **Keep licences apart.** Nothing outside `gym-web-ale` may include GPL code, and no game ROMs may be added anywhere.

## Comparing with Python

`npm test` replays short recordings in `test/fixtures`. For a change to an environment, run the full comparison as well:

```sh
pip install "gymnasium[mujoco]==1.4.0" mujoco==4.2.0 box2d==2.3.10 pygame-ce==2.5.8
python3 test/parity/ref_core.py && node test/parity/compare_core.js
python3 test/parity/ref_mujoco.py && node test/parity/compare_mujoco.js
python3 test/parity/ref_box2d.py && node test/parity/compare_box2d.js
python3 test/parity/ref_ale.py && node test/parity/compare_ale.js <folder of ROMs>   # also needs ale-py
```
