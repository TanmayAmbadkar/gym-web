import warnings

import gymnasium as gym
import numpy as np

warnings.filterwarnings("ignore")
res = {}
for id_ in ("HalfCheetah-v5", "Ant-v5"):
    L = []
    for seed in (0, 42, 123456789):
        es = [gym.make(id_, disable_env_checker=True) for _ in "ab"]
        for e in es:
            e.reset(seed=seed)
        es[0].action_space.seed(seed + 1)
        d = es[1].unwrapped.data
        d.qpos[2] = np.nextafter(d.qpos[2], 9)
        f = None
        for t in range(1000):
            a = es[0].action_space.sample()
            o = [e.step(a) for e in es]
            if np.max(np.abs(o[0][0] - o[1][0]) / np.maximum(1, np.abs(o[0][0]))) > 1e-6:
                f = t
                break
            if o[0][2]:
                break
        L.append(f if f is not None else f"ok/{t + 1}")
    print(id_, "native vs native+1ulp, first >1e-6 at", L)
