# reference: Python Gymnasium. 3 seeds x up to 1000 steps per env, own sampled actions
import base64
import json
import time
from unittest import mock

import gymnasium as gym
import mujoco
import numpy as np


def b(a):
    return base64.b64encode(np.asarray(a, np.float64).tobytes()).decode()


out = {}
ids = [
    f"{n}-v{v}"
    for n in "Ant HalfCheetah Hopper Humanoid HumanoidStandup InvertedDoublePendulum InvertedPendulum Pusher Reacher Swimmer Walker2d".split()
    for v in (4, 5)
]
extra = [
    ("Ant-v4", dict(use_contact_forces=True)),
    (
        "Ant-v5",
        dict(
            exclude_current_positions_from_observation=False,
            include_cfrc_ext_in_observation=False,
            healthy_z_range=(0.3, 0.9),
        ),
    ),
    ("Humanoid-v5", dict(include_cvel_in_observation=False, contact_cost_weight=1e-5)),
    ("Hopper-v5", dict(terminate_when_unhealthy=False)),
    ("HalfCheetah-v5", dict(frame_skip=1, reset_noise_scale=0.5)),
    ("InvertedDoublePendulum-v5", dict(healthy_reward=3.0)),
    ("Pusher-v5", dict(reward_near_weight=2.0)),
]
T = 0
N = 0
for id_, kw in [(i, {}) for i in ids] + extra:
    with (
        mock.patch.object(mujoco, "__version__", "2.3.7")
        if id_ == "Pusher-v4"
        else mock.patch.object(mujoco, "__doc__", "")
    ):
        e = gym.make(id_, disable_env_checker=True, **kw)
    u = e.unwrapped
    runs = []
    for seed in (0, 42, 123456789):
        e.action_space.seed(seed + 1)
        o, i = e.reset(seed=seed)
        O = [o]
        R = []
        D = []
        A = []
        I = [i]
        S = []

        def full():
            return np.concatenate([[u.data.time], u.data.qpos, u.data.qvel, u.data.qacc_warmstart])

        S.append(full())
        for _t in range(1000):
            a = e.action_space.sample()
            t0 = time.perf_counter()
            o, r, te, tr, i = e.step(a)
            T += time.perf_counter() - t0
            N += 1
            A.append(a)
            O.append(o)
            R.append(r)
            D.append([te, tr])
            I.append(i)
            S.append(full())
            if te or tr:
                break
        runs.append(
            dict(
                seed=seed,
                n=len(R),
                O=b(O),
                R=b(R),
                D=[[int(x), int(y)] for x, y in D],
                A=b(A),
                S=b(S),
                I=[{k: (np.asarray(v).tolist()) for k, v in x.items()} for x in I],
            )
        )
    out[id_ + json.dumps(kw)] = dict(
        id=id_,
        kw=kw,
        act=str(e.action_space),
        low=b(e.action_space.low),
        high=b(e.action_space.high),
        obs=list(e.observation_space.shape),
        dt=u.dt,
        max=e.spec.max_episode_steps,
        fps=u.metadata["render_fps"],
        runs=runs,
    )
open("test/parity/ref_mujoco.json", "w").write(json.dumps(out).replace("Infinity", "1e999"))
print(N, "steps", N / T, "steps/s")
