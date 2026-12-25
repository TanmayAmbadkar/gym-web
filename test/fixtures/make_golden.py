"""Records short runs of Python Gymnasium for the JavaScript tests: python3 test/fixtures/make_golden.py

Needs gymnasium 1.4.0 with mujoco 4.2.0, box2d 2.3.10 and pygame-ce 2.5.8.
"""

import hashlib
import json
import os
import warnings
from pathlib import Path

os.environ.setdefault("SDL_VIDEODRIVER", "dummy")
warnings.filterwarnings("ignore")

import gymnasium as gym  # noqa: E402
import numpy as np  # noqa: E402

CLASSIC = ["CartPole-v1", "MountainCar-v0", "MountainCarContinuous-v0", "Pendulum-v1", "Acrobot-v1"]
TOY = ["Blackjack-v1", "FrozenLake-v1", "CliffWalking-v1", "CliffWalkingSlippery-v1", "Taxi-v4"]
BOX2D = [
    "LunarLander-v3",
    "LunarLanderContinuous-v3",
    "BipedalWalker-v3",
    "BipedalWalkerHardcore-v3",
    "CarRacing-v3",
]
ROBOTS = "Ant HalfCheetah Hopper Humanoid HumanoidStandup InvertedDoublePendulum InvertedPendulum Pusher Reacher Swimmer Walker2d"
STEPS = 30


def encode(observation):
    """Numbers as they are; pictures as a hash."""
    flat = np.ravel(observation)
    if flat.size > 1000:
        return hashlib.sha256(np.ascontiguousarray(observation).tobytes()).hexdigest()
    return [float(x) for x in flat]


def record(env_id):
    env = gym.make(env_id, disable_env_checker=True)
    env.action_space.seed(7)
    observation, _ = env.reset(seed=42)
    run = {"id": env_id, "first": encode(observation), "actions": [], "rewards": [], "ends": []}
    for _ in range(STEPS):
        action = env.action_space.sample()
        observation, reward, terminated, truncated, _ = env.step(action)
        run["actions"].append([float(x) for x in np.ravel(action)])
        run["rewards"].append(float(reward))
        run["ends"].append([int(terminated), int(truncated)])
        if terminated or truncated:
            break
    run["last"] = encode(observation)
    return run


ids = CLASSIC + TOY + BOX2D + [f"{name}-v5" for name in ROBOTS.split()]
path = Path(__file__).with_name("golden.json")
path.write_text(json.dumps([record(i) for i in ids]))
print(len(ids), "environments,", path.stat().st_size // 1024, "KB")
