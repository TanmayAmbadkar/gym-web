import { createGym, gym } from '../packages/gym-web/src/widget.js';
import { describe, ids } from '../packages/gym-web-policies/src/index.js';

const $ = (id) => document.getElementById(id);
const title = (id) => id.replace(/([a-z])([A-Z])/g, '$1 $2').replace('-v', ' v');
const round = (x) => (Math.abs(x) >= 100 ? Math.round(x).toLocaleString() : x.toFixed(2));

// Older versions play the same way, so only the newest is listed.
const shown = ids.filter(
  (id) => (gym.registry[id] && !/^CartPole-v0$|-v4$/.test(id)) || id === 'Taxi-v4',
);
const groups = Object.groupBy(shown, (id) => gym.registry[id].family.name);

const el = createGym('#stage', {
  env: shown.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'CartPole-v1',
  policy: 'network',
  widgets: ['view', 'hud', 'camera', 'controls', 'network', 'reward'],
  theme: { height: '380px' },
});

for (const [name, list] of Object.entries(groups)) {
  const heading = Object.assign(document.createElement('h2'), { textContent: name });
  const options = Object.assign(document.createElement('optgroup'), { label: name });
  $('list').append(heading);
  $('pick').append(options);
  for (const id of list) {
    const button = document.createElement('button');
    const score = Object.assign(document.createElement('span'), {
      textContent: round(describe(id).score.mean),
    });
    button.dataset.env = id;
    button.append(title(id), score);
    $('list').append(button);
    options.append(new Option(title(id), id));
  }
}

function show(id) {
  if (el.envId !== id) el.envId = id;
  history.replaceState(null, '', `#${id}`);
  $('pick').value = id;
  for (const b of $('list').querySelectorAll('button'))
    b.setAttribute('aria-pressed', b.dataset.env === id);
  const { about, score } = describe(id);
  const goal = gym.registry[id].reward_threshold;
  $('about').textContent = about;
  const facts = [
    ['Average score', round(score.mean)],
    ['Needed to solve it', goal === null ? 'not defined' : String(goal)],
    ['Solved', goal === null ? '–' : score.mean >= goal ? 'Yes' : 'No'],
  ];
  $('facts').replaceChildren(
    ...facts.map(([name, value]) => {
      const div = document.createElement('div');
      div.append(
        Object.assign(document.createElement('dt'), { textContent: name }),
        Object.assign(document.createElement('dd'), { textContent: value }),
      );
      return div;
    }),
  );
}
$('list').addEventListener('click', (e) => {
  const id = e.target.closest('button')?.dataset.env;
  if (id) show(id);
});
$('pick').addEventListener('change', () => show($('pick').value));
show(el.envId);
