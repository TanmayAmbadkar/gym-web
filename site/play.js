import { createGym } from '../packages/gym-web/src/widget.js';
import '../packages/gym-web-policies/src/index.js';

const GAMES = {
  LunarLander: {
    env: 'LunarLander-v3',
    how: 'Land between the flags. Up fires the main engine; left and right turn. On a phone, hold the buttons.',
  },
  CarRacing: {
    env: 'CarRacing-v3',
    // Buttons need whole-number actions; the network keeps the wheel and pedals it was made for.
    yours: { continuous: false },
    how: 'Follow the road. Up is gas, down is brake, and left and right steer. On a phone, hold the buttons.',
  },
  MountainCar: {
    env: 'MountainCar-v0',
    how: 'Reach the flag. The engine is too weak to drive straight up, so rock back and forth with left and right.',
  },
  Acrobot: {
    env: 'Acrobot-v1',
    how: 'Swing the tip above the line by turning the middle joint with left and right.',
  },
};
const $ = (id) => document.getElementById(id);
let game = 'LunarLander';
let done = {};

const base = { env: GAMES[game].env, paused: true };
const you = createGym('#you', { ...base, policy: 'manual', widgets: ['view', 'hud', 'actions'] });
const net = createGym('#net', { ...base, policy: 'network', widgets: ['view', 'hud'] });

for (const name of Object.keys(GAMES)) {
  const b = Object.assign(document.createElement('button'), { textContent: name });
  b.addEventListener('click', () => choose(name));
  $('games').append(b);
}

function round() {
  done = {};
  $('result').textContent = 'Press an arrow key or a button to start.';
  $('mine').textContent = $('its').textContent = '';
  const seed = Math.floor(Math.random() * 1e6);
  for (const el of [you, net]) {
    el.pause();
    el.seed = seed;
    el.reset(seed);
  }
  you.focus();
}
function choose(name) {
  game = name;
  const { env, how, yours } = GAMES[name];
  $('how').textContent = how;
  for (const b of $('games').children) b.setAttribute('aria-pressed', b.textContent === name);
  if (yours) you.setAttribute('kwargs', JSON.stringify(yours));
  else you.removeAttribute('kwargs');
  you.envId = net.envId = env;
  round();
}
const start = () => {
  if (you.playing || 'you' in done) return;
  $('result').textContent = '';
  you.play();
  net.play();
};
you.tabIndex = 0;
addEventListener('keydown', (e) => {
  if (!e.key.startsWith('Arrow') || e.target.closest?.('select, input')) return;
  e.preventDefault();
  if (document.activeElement !== you) {
    you.focus();
    you.dispatchEvent(new KeyboardEvent('keydown', { key: e.key }));
  }
  start();
});
you.addEventListener('pointerdown', start);

for (const [name, el, label] of [
  ['you', you, 'mine'],
  ['net', net, 'its'],
])
  el.addEventListener('episode', (e) => {
    if (name in done) return;
    done[name] = e.detail.return;
    $(label).textContent = e.detail.return.toFixed(0);
    el.pause();
    if ('you' in done && 'net' in done) {
      const gap = done.you - done.net;
      $('result').textContent =
        Math.abs(gap) < 0.5 ? 'A draw.' : gap > 0 ? 'You win.' : 'The network wins.';
    }
  });
you.addEventListener('ready', () => you.focus());
$('again').addEventListener('click', round);
choose(game);
