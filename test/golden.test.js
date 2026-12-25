// Every environment against a short recording of Python Gymnasium.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { before, test } from 'node:test';
import { make } from '../packages/gym-web/src/index.js';
import { golden, loadEngines } from './helpers.js';

before(loadEngines);

const TOLERANCE = 1e-6; // contacts amplify the last digit a little over 30 steps
const near = (a, b, what) =>
  assert.ok(Math.abs(a - b) <= TOLERANCE * Math.max(1, Math.abs(b)), `${what}: ${a} is not ${b}`);
function same(observation, expected, what) {
  if (typeof expected === 'string')
    return assert.equal(createHash('sha256').update(observation).digest('hex'), expected, what);
  const list = typeof observation === 'number' ? [observation] : [...observation];
  assert.equal(list.length, expected.length, what);
  list.forEach((x, i) => near(x, expected[i], `${what} ${i}`));
}

for (const run of golden)
  test(run.id, () => {
    const env = make(run.id);
    env.action_space.seed(7);
    let [observation] = env.reset({ seed: 42 });
    same(observation, run.first, 'first observation');
    run.actions.forEach((expected, t) => {
      const action = env.action_space.sample();
      assert.deepEqual(typeof action === 'number' ? [action] : [...action], expected, 'action');
      const [next, reward, terminated, truncated] = env.step(action);
      near(reward, run.rewards[t], `reward ${t}`);
      assert.deepEqual([+terminated, +truncated], run.ends[t], `end ${t}`);
      observation = next;
    });
    same(observation, run.last, 'last observation');
    env.close();
  });
