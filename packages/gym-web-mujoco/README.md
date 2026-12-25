# gym-web-mujoco

Adds Gymnasium's 22 MuJoCo environments to [gym-web](https://www.npmjs.com/package/gym-web), using Google DeepMind's MuJoCo 4.2.0 compiled to WebAssembly.

```js
import { init, make } from 'gym-web';
import 'gym-web-mujoco';
await init('Ant-v5');
const env = make('Ant-v5', { ctrl_cost_weight: 0.5 });
```

See gym-web's README for the `<gym-env>` element, widgets and options. Pass a model's XML text as `xml_file` to load your own robot.
