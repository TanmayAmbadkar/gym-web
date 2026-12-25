import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Discrete, Env, make, register, registry } from '../packages/gym-web/src/index.js';
import '../packages/gym-web-ale/src/index.js';

test('the same seed gives the same episode', () => {
  const run = () => {
    const env = make('CartPole-v1');
    const seen = [[...env.reset({ seed: 5 })[0]]];
    for (let t = 0; t < 5; t++) seen.push([...env.step(t % 2)[0]]);
    return seen;
  };
  assert.deepEqual(run(), run());
});

test('misuse is reported', () => {
  assert.throws(() => make('Nope-v0'), /doesn't exist/);
  assert.throws(() => make('CartPole-v1').step(0), /before calling env.reset/);
  const env = make('CartPole-v1');
  env.reset();
  assert.throws(() => env.step(2), /not an action/);
});

test('your own environment, with a time limit', () => {
  class Walk extends Env {
    action_space = new Discrete(2);
    reset({ seed } = {}) {
      this._seed(seed);
      return [0, {}];
    }
    step() {
      return [0, 1, false, false, {}];
    }
  }
  register({ id: 'Walk-v0', entry_point: () => new Walk(), max_episode_steps: 3 });
  const env = make('Walk-v0');
  env.reset();
  assert.deepEqual(
    [0, 0, 0].map((a) => env.step(a)[3]),
    [false, false, true],
  );
});

test('Atari registers every id without any game files', () => {
  const atari = Object.values(registry).filter((s) => s.family.name === 'Atari');
  assert.equal(atari.length, 352);
});
