import { createGym, gym } from '../packages/gym-web/src/widget.js';
import { Network } from '../packages/gym-web-policies/src/network.js';

const $ = (id) => document.getElementById(id);
const VARIATIONS = 40;
const KEEP = 8;
const HIDDEN = 8;

const el = createGym('#stage', {
  env: 'CartPole-v1',
  policy: 'zero',
  widgets: ['view', 'hud', 'network'],
  theme: { height: '260px' },
});

const gaussian = () =>
  Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;

/** A network with one hidden layer, from one long list of weights */
function network(env, w) {
  const inputs = env.observation_space.shape[0];
  const { n, low, high } = env.action_space;
  const outputs = n ?? low.length;
  let at = 0;
  const take = (k) => w.slice(at, (at += k));
  const layer = (a, b, activation) => ({
    inputs: a,
    outputs: b,
    weights: take(a * b),
    bias: take(b),
    activation,
  });
  return new Network({
    layers: [layer(inputs, HIDDEN, 'tanh'), layer(HIDDEN, outputs, 'linear')],
    output: n ? 'argmax' : { low, high },
  });
}
const size = (env) => {
  const outputs = env.action_space.n ?? env.action_space.low.length;
  return (env.observation_space.shape[0] + 1) * HIDDEN + (HIDDEN + 1) * outputs;
};

function episode(env, net, seed) {
  let [observation] = env.reset({ seed });
  let total = 0;
  for (;;) {
    const action = net.act(observation);
    const [next, reward, terminated, truncated] = env.step(
      env.action_space.n ? action : Float32Array.from(action),
    );
    observation = next;
    total += reward;
    if (terminated || truncated) return total;
  }
}

const breathe = () => new Promise((resolve) => setTimeout(resolve));
let run = 0;
let history = [];
let best = null;

async function train() {
  const mine = ++run;
  const id = $('env').value;
  const env = gym.make(id);
  const count = size(env);
  let centre = new Array(count).fill(0);
  let spread = new Array(count).fill(1);
  history = [];
  best = null;
  $('save').disabled = true;
  for (let generation = 1; mine === run; generation++) {
    const seeds = Array.from({ length: 3 }, () => Math.floor(Math.random() * 1e9));
    const tried = [];
    for (let i = 0; i < VARIATIONS; i++) {
      const w = centre.map((c, k) => c + spread[k] * gaussian());
      const net = network(env, w);
      tried.push({ w, score: mean(seeds.map((s) => episode(env, net, s))) });
      if (i % 4 === 3) await breathe();
      if (mine !== run) return env.close();
    }
    tried.sort((a, b) => b.score - a.score);
    const kept = tried.slice(0, KEEP).map((t) => t.w);
    centre = centre.map((_, k) => mean(kept.map((w) => w[k])));
    // A little extra spread at first keeps the search from settling too soon.
    spread = spread.map(
      (_, k) =>
        Math.sqrt(mean(kept.map((w) => (w[k] - centre[k]) ** 2))) +
        0.3 * Math.max(0, 1 - generation / 20),
    );
    const net = network(env, centre);
    const score = mean([1, 2, 3, 4, 5].map((s) => episode(env, net, s)));
    history.push([tried[0].score, mean(tried.map((t) => t.score))]);
    if (!best || score >= best.score) {
      best = { id, score, w: centre };
      const policy = (observation) => net.act(observation);
      policy.network = net;
      if (el.envId === id) el.setPolicy(policy);
      $('save').disabled = false;
    }
    const goal = gym.registry[id].reward_threshold;
    const solved = goal !== null && best.score >= goal;
    $('status').textContent =
      `Generation ${generation}: best network scores ${best.score.toFixed(0)}` +
      (goal === null
        ? '.'
        : solved
          ? `, enough to solve it (${goal}).`
          : ` of the ${goal} needed.`);
    draw();
    if (solved || generation === 60) return stop();
  }
}
function stop() {
  run++;
  $('go').textContent = 'Train again';
}

function draw() {
  const canvas = $('chart');
  const ratio = devicePixelRatio || 1;
  const { clientWidth: w, clientHeight: h } = canvas;
  canvas.width = w * ratio;
  canvas.height = h * ratio;
  const g = canvas.getContext('2d');
  g.scale(ratio, ratio);
  if (!history.length) return;
  const all = history.flat();
  const low = Math.min(...all);
  const range = Math.max(...all) - low || 1;
  const y = (v) => h - 24 - ((v - low) / range) * (h - 56);
  const x = (i) => 56 + (i / Math.max(9, history.length - 1)) * (w - 76);
  g.font = '15px "Hanken Grotesk", system-ui, sans-serif';
  g.fillStyle = '#b4cbe0';
  g.fillText(low.toFixed(0), 8, y(low) + 5);
  g.fillText((low + range).toFixed(0), 8, y(low + range) + 5);
  for (const [k, colour, name] of [
    [1, '#ff5c8a', 'average'],
    [0, '#8fd3ff', 'best'],
  ]) {
    g.strokeStyle = g.fillStyle = colour;
    g.lineWidth = 2;
    g.beginPath();
    history.forEach((p, i) => g.lineTo(x(i), y(p[k])));
    g.stroke();
    g.fillText(name, w - 74 - k * 80, 18);
  }
}

$('go').addEventListener('click', () => {
  $('go').textContent = 'Start over';
  train();
});
$('env').addEventListener('change', () => {
  stop();
  el.policy = 'zero';
  el.envId = $('env').value;
  $('go').textContent = 'Train';
  $('status').textContent = 'Press Train to begin.';
  $('save').disabled = true;
  history = [];
  draw();
});
$('save').addEventListener('click', async () => {
  const text = JSON.stringify({ env: best.id, hidden: HIDDEN, weights: best.w });
  try {
    await navigator.clipboard.writeText(text);
    $('save').textContent = 'Copied';
  } catch {
    $('save').textContent = 'Copying is blocked here';
  }
  setTimeout(() => ($('save').textContent = 'Copy weights'), 1600);
});
