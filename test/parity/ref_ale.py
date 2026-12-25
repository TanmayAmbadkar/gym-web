# Records Python ale_py: every game's spaces, and hashes of each observation.
import hashlib
import json

import ale_py
import gymnasium as gym
import numpy as np

gym.register_envs(ale_py)


def H(o):
    return hashlib.sha256(np.ascontiguousarray(o).tobytes()).hexdigest()[:16]


v5 = sorted(k for k in gym.registry if k.startswith("ALE/"))
leg = sorted(
    k
    for k, s in gym.registry.items()
    if "ale_py" in str(s.entry_point) and not k.startswith("ALE/")
)
cfg = [(k, {}, 120) for k in v5] + [(k, {}, 60) for k in leg]
cfg += [
    ("ALE/Breakout-v5", dict(obs_type="ram"), 1500),
    ("ALE/Pong-v5", dict(obs_type="grayscale"), 1500),
    ("ALE/SpaceInvaders-v5", dict(full_action_space=True), 800),
    ("ALE/Breakout-v5", dict(mode=4, difficulty=1), 400),
    ("ALE/Seaquest-v5", dict(frameskip=[3, 7]), 400),
    ("ALE/Breakout-v5", dict(repeat_action_probability=0.0, frameskip=1), 3000),
    ("ALE/Pong-v5", dict(max_num_frames_per_episode=600), 400),
    ("ALE/MsPacman-v5", {}, 1500),
]
out = []
for id_, kw, n in cfg:
    e = gym.make(
        id_,
        disable_env_checker=True,
        **{k: tuple(v) if k == "frameskip" and isinstance(v, list) else v for k, v in kw.items()},
    )
    e.action_space.seed(5)
    o, i = e.reset(seed=11)
    h = [H(o)]
    r = []
    d = []
    inf = [[int(i["lives"]), int(i["episode_frame_number"]), int(i["frame_number"])]]
    seeds = [int(x) for x in i["seeds"]]
    for _t in range(n):
        o, x, te, tr, i = e.step(e.action_space.sample())
        h.append(H(o))
        r.append(float(x))
        d.append([int(te), int(tr)])
        inf.append([int(i["lives"]), int(i["episode_frame_number"]), int(i["frame_number"])])
        if te or tr:
            o, i = e.reset()
            h.append(H(o))
    s = e.spec
    out.append(
        dict(
            id=id_,
            kw=kw,
            act=str(e.action_space),
            obs=str(e.observation_space),
            means=e.unwrapped.get_action_meanings(),
            h=h,
            r=r,
            d=d,
            inf=inf,
            seeds=seeds,
        )
    )
json.dump(dict(ids=v5 + leg, runs=out), open("test/parity/ref_ale.json", "w"))
print(len(cfg), sum(len(x["r"]) for x in out))
