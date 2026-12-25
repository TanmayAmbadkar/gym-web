# Records Python Gymnasium's classic control and toy text: seeds, sampled actions, every observation and reward.
import json

import gymnasium as gym
import numpy as np
from gymnasium.envs.toy_text.frozen_lake import generate_random_map

out = []
cfg = [
    (i, {})
    for i in "CartPole-v0 CartPole-v1 MountainCar-v0 MountainCarContinuous-v0 Pendulum-v1 Acrobot-v1 Blackjack-v1 FrozenLake-v1 FrozenLake8x8-v1 CliffWalking-v1 CliffWalkingSlippery-v1 Taxi-v4".split()
]
cfg += [
    ("CartPole-v1", dict(sutton_barto_reward=True)),
    ("Pendulum-v1", dict(g=9.81)),
    ("MountainCar-v0", dict(goal_velocity=0.01)),
    ("Blackjack-v1", dict(natural=True, sab=False)),
    ("FrozenLake-v1", dict(is_slippery=False)),
    ("FrozenLake-v1", dict(success_rate=0.7, reward_schedule=[10, -5, -1])),
    ("Taxi-v4", dict(is_rainy=True, fickle_passenger=True)),
    (
        "Taxi-v4",
        dict(is_rainy=True, rainy_probability=0.5, fickle_passenger=True, fickle_probability=1.0),
    ),
]


def sp(s):
    return [flat(s.low), flat(s.high), list(s.shape), str(s.dtype)] if hasattr(s, "low") else str(s)


def flat(o):
    return [float(x) for x in np.ravel(o)]


for id_, kw in cfg:
    e = gym.make(id_, disable_env_checker=True, **kw)
    eps = []
    e.action_space.seed(7)
    for ep in range(60):
        o, i = e.reset(seed=ep * 991 if ep % 3 == 0 else None)
        E = dict(
            seed=ep * 991 if ep % 3 == 0 else None,
            o=[flat(o)],
            i=[{k: flat(v) for k, v in i.items()}],
            a=[],
            r=[],
            d=[],
        )
        for _t in range(400):
            # MountainCar: half the episodes push with the velocity, so the goal is reached
            a = e.action_space.sample()
            if "MountainCar" in id_ and ep % 2:
                a = (
                    (0 if o[1] < 0 else 2)
                    if id_ == "MountainCar-v0"
                    else np.array([-1 if o[1] < 0 else 1], np.float32)
                )
            o, r, te, tr, i = e.step(a)
            E["a"].append(flat(a))
            E["o"].append(flat(o))
            E["r"].append(float(r))
            E["d"].append([int(te), int(tr)])
            E["i"].append({k: flat(v) for k, v in i.items()})
            if te or tr:
                break
        eps.append(E)
    out.append(
        dict(
            id=id_,
            kw=kw,
            act=sp(e.action_space),
            obs=sp(e.observation_space),
            max=e.spec.max_episode_steps,
            thr=e.spec.reward_threshold,
            fps=e.metadata["render_fps"],
            eps=eps,
        )
    )
maps = [
    [n, p, s, generate_random_map(n, p, s)]
    for n, p, s in ((8, 0.8, 1), (4, 0.6, 2), (12, 0.7, 3), (8, 0.55, 4))
]
json.dump(dict(envs=out, maps=maps), open("test/parity/ref_core.json", "w"))
t = open("test/parity/ref_core.json").read()
open("test/parity/ref_core.json", "w").write(t.replace("Infinity", "1e999"))
