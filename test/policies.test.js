import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import { make, registry } from '../packages/gym-web/src/index.js';
import { describe, ids, load } from '../packages/gym-web-policies/src/index.js';
import * as circuit from '../packages/gym-web-policies/src/circuit.js';
import { loadEngines, play } from './helpers.js';

before(loadEngines);
const kwargs = (id) => (id === 'Pusher-v4' ? { force: true } : {});

test('every network gives valid actions', async () => {
  for (const id of ids) {
    const env = make(id, kwargs(id));
    const policy = await load(id, env);
    const [observation] = env.reset({ seed: 1 });
    const action = policy(observation, 0);
    const { n, low } = env.action_space;
    if (n) assert.ok(env.action_space.contains(action), id);
    else assert.ok(action.length === low.length && action.every(Number.isFinite), id);
    assert.ok(describe(id).score, `${id} has no score: run scripts/score-policies.js`);
    env.close();
  }
});

for (const id of [
  'CartPole-v1',
  'MountainCar-v0',
  'Acrobot-v1',
  'LunarLander-v3',
  'InvertedPendulum-v5',
  'InvertedDoublePendulum-v5',
])
  test(`the network solves ${id}`, async () => {
    const env = make(id);
    const policy = await load(id, env);
    let sum = 0;
    for (let seed = 0; seed < 20; seed++) sum += play(env, policy, seed);
    assert.ok(sum / 20 >= registry[id].reward_threshold, `scored ${sum / 20}`);
    env.close();
  });

test('a circuit computes the rule it was built from', () => {
  const { abs, above, build, clip, graph, inputs, max, min, unless } = circuit;
  const [a, b] = inputs(2);
  const outputs = [
    abs(a),
    max(a, b),
    min(a, b),
    clip(a, -1, 2),
    graph(b, [
      [-9, 1],
      [0, 2],
      [9, -3],
    ]),
    unless(a, above(b, 0), 20),
  ];
  const net = build(2, outputs, { output: 'argmax' });
  for (const [x, y] of [
    [-3, 1],
    [0.5, -2],
    [4, 4],
    [-1, -6],
  ]) {
    const expected = [
      Math.abs(x),
      Math.max(x, y),
      Math.min(x, y),
      Math.min(2, Math.max(-1, x)),
      y < 0 ? 1 + (y + 9) / 9 : 2 - (y * 5) / 9,
      y > 0 ? 0 : x,
    ];
    net
      .forward([x, y])
      .forEach((v, i) =>
        assert.ok(Math.abs(v - expected[i]) < 1e-4, `output ${i}: ${v}, not ${expected[i]}`),
      );
  }
});

test('memory lasts for an episode and no longer', async () => {
  const policy = await load('Swimmer-v5');
  const still = new Array(8).fill(0);
  const first = policy(still, 0);
  assert.notDeepEqual(policy(still, 1), first);
  assert.deepEqual(policy(still, 0), first);
});
