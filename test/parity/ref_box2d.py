# Records Python Gymnasium's Box2D environments (box2d 2.3.10, pygame-ce 2.5.8).
import hashlib
import json
import os

import gymnasium as gym
import numpy as np

os.environ.setdefault("SDL_VIDEODRIVER", "dummy")
from gymnasium.envs.box2d.bipedal_walker import BipedalWalkerHeuristics
from gymnasium.envs.box2d.lunar_lander import heuristic

cfg = [
    ("LunarLander-v3", {}, 40),
    ("LunarLanderContinuous-v3", {}, 40),
    ("LunarLander-v3", dict(enable_wind=True, gravity=-9.0), 20),
    (
        "LunarLander-v3",
        dict(continuous=True, enable_wind=True, wind_power=19.0, turbulence_power=1.9),
        20,
    ),
    ("BipedalWalker-v3", {}, 16),
    ("BipedalWalkerHardcore-v3", {}, 20),
    ("CarRacing-v3", {}, 4),
    ("CarRacing-v3", dict(continuous=False), 3),
    ("CarRacing-v3", dict(domain_randomize=True), 2),
]
out = []


def H(o):
    return hashlib.sha256(np.ascontiguousarray(o).tobytes()).hexdigest()[:16]


for id_, kw, n in cfg:
    e = gym.make(id_, disable_env_checker=True, **kw)
    e.action_space.seed(3)
    car = "Car" in id_
    eps = []
    enc = (lambda o: H(o)) if car else (lambda o: [float(x) for x in o])
    for k in range(n):
        seed = k * 7 if k % 3 == 0 or (kw.get("domain_randomize") and k == 0) else None
        o, _ = e.reset(seed=seed)
        E = dict(seed=seed, o=[enc(o)], r=[], d=[], a=[], lap=[])
        w = BipedalWalkerHeuristics()
        w.a = np.zeros(4)
        rng = np.random.default_rng(k)
        for t in range(500 if car else 1600):
            if k % 2 == 0 or car and k == 2:
                a = e.action_space.sample()
            elif "Lunar" in id_:
                a = heuristic(e, o)
                a = a.astype(np.float32) if hasattr(a, "astype") else a
            elif "Bip" in id_:
                a = w.step_heuristic(o).astype(np.float32)
            else:
                a = (
                    np.array(
                        [
                            0.3 * np.sin(t / 20),
                            0.4 if t % 50 < 35 else 0,
                            0.95 if t % 200 > 190 else (0.3 if t % 50 > 45 else 0),
                        ],
                        np.float32,
                    )
                    if kw.get("continuous", True)
                    else int([3, 3, 3, 1, 2, 3, 0, 4][t // 5 % 8])
                )
            o, r, te, tr, i = e.step(a)
            E["a"].append([float(x) for x in np.ravel(a)])
            E["o"].append(enc(o))
            E["r"].append(float(r))
            E["d"].append([int(te), int(tr)])
            E["lap"].append(i.get("lap_finished"))
            if te or tr:
                break
        eps.append(E)

    def s(s):
        return (
            [
                [float(x) for x in np.ravel(s.low)[:40]],
                [float(x) for x in np.ravel(s.high)[:40]],
                list(s.shape),
                str(s.dtype),
            ]
            if hasattr(s, "low")
            else str(s)
        )

    out.append(
        dict(
            id=id_,
            kw=kw,
            act=s(e.action_space),
            obs=s(e.observation_space),
            max=e.spec.max_episode_steps,
            eps=eps,
        )
    )
    print(id_, kw, sum(len(x["r"]) for x in eps), flush=True)
json.dump(out, open("test/parity/ref_box2d.json", "w"))
