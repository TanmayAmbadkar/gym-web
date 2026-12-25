import { WIDGETS, createGym, gym } from '../packages/gym-web/src/widget.js';
const { registry } = gym;
const $ = (id) => document.getElementById(id);
const NAMES = {
  picker: 'Env menu',
  view: 'Picture',
  hud: 'Score',
  camera: 'Camera',
  controls: 'Controls',
  policy: 'Policy menu',
  code: 'Code editor',
  actions: 'Actions',
  network: 'Network',
  observation: 'Observations',
  reward: 'Reward chart',
};
const S = {
  env: document.body.dataset.env,
  widgets: document.body.dataset.widgets.split(' '),
  policy: 'demo',
  seed: '42',
  speed: '1',
  scheme: 'light',
  accent: '#1f7ae0',
  height: '360',
  tab: 'html',
  host: 'npm',
};
try {
  Object.assign(S, JSON.parse(localStorage.getItem(document.body.dataset.key) || '{}'));
} catch {
  // Storage can be blocked; the defaults do.
}
const hot = window.claude?.hot;
if (hot?.data?.env) Object.assign(S, hot.data);
$('wid').innerHTML = WIDGETS.map(
  (w) => `<label><input type="checkbox" id="w-${w}">${NAMES[w]}</label>`,
).join('');
const groups = {};
for (const s of Object.values(registry)) if (s.listed) (groups[s.family.name] ??= []).push(s.id);
$('env').innerHTML = Object.entries(groups)
  .map(
    ([g, l]) =>
      `<optgroup label="${g}">${l.map((k) => `<option>${k}</option>`).join('')}</optgroup>`,
  )
  .join('');
if (!registry[S.env]) S.env = document.body.dataset.env;
const FIELDS = ['env', 'policy', 'seed', 'speed', 'scheme', 'accent', 'height', 'host'];
for (const f of FIELDS) $(f).value = S[f];
for (const w of WIDGETS) $('w-' + w).checked = S.widgets.includes(w);

// Text on the accent colour: white or near-black, whichever contrasts more.
const onAccent = () => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(S.accent.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  const L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return 1.05 / (L + 0.05) > (L + 0.05) / 0.055 ? '#fff' : '#111';
};
const theme = () => ({ accent: S.accent, 'on-accent': onAccent(), height: S.height + 'px' });
const el = createGym('#site', {
  env: S.env,
  widgets: S.widgets,
  policy: S.policy,
  seed: S.seed || null,
  speed: S.speed,
  theme: theme(),
});
window.el = el;

const BASE = {
  npm: 'https://cdn.jsdelivr.net/npm/',
  github: 'https://cdn.jsdelivr.net/gh/YOUR-NAME/gym-web@1.0.0/packages/',
  self: '/gym-web/packages/',
};
function code() {
  const seed = /^\d+$/.test(S.seed) ? S.seed : '';
  const tag = S.host === 'npm' ? '@1' : '';
  const url = (pkg, file) => `${BASE[S.host]}${pkg}${tag}/src/${file}`;
  const addon = { MuJoCo: 'gym-web-mujoco', Box2D: 'gym-web-box2d', Atari: 'gym-web-ale' }[
    registry[S.env].family.name
  ];
  const addons = [addon, S.policy === 'network' && 'gym-web-policies'].filter(Boolean);
  const roms = addon === 'gym-web-ale' ? '/roms/' : '';
  const attrs = [
    ['env', S.env],
    ['widgets', S.widgets.join(' ')],
    ['policy', S.policy === 'demo' ? '' : S.policy],
    ['seed', seed],
    ['roms', roms],
    ['speed', S.speed === '1' ? '' : S.speed],
  ].filter(([k, v]) => v || k === 'widgets');
  const vars = Object.entries(theme());
  const css = vars.map(([k, v]) => `--gym-${k}: ${v}`).join('; ');
  if (S.tab === 'html')
    return `<script type="module" src="${url('gym-web', 'widget.js')}"></script>\n${addons.map((a) => `<script type="module" src="${url(a, 'index.js')}"></script>\n`).join('')}\n<gym-env\n${attrs.map(([k, v]) => `  ${k}="${v}"`).join('\n')}\n  style="${css}"\n></gym-env>`;
  if (S.tab === 'react')
    return `// npm install gym-web${addons.map((a) => ' ' + a).join('')}   (React 19 or later)\nimport 'gym-web/widget';\n${addons.map((a) => `import '${a}';\n`).join('')}\nexport default function Demo() {\n  return (\n    <gym-env\n${attrs.map(([k, v]) => `      ${k}="${v}"`).join('\n')}\n      style={{ ${vars.map(([k, v]) => `'--gym-${k}': '${v}'`).join(', ')} }}\n    />\n  );\n}`;
  return `import { createGym } from '${url('gym-web', 'widget.js')}';\n${addons.map((a) => `import '${url(a, 'index.js')}';\n`).join('')}\nconst demo = createGym('#demo', {\n  env: '${S.env}',\n  widgets: [${S.widgets.map((w) => `'${w}'`).join(', ')}],\n  policy: '${S.policy}',             // or your own function: (obs, t, env) => action\n${seed ? `  seed: ${seed},\n` : ''}${roms ? `  roms: '${roms}',\n` : ''}  speed: ${S.speed === 'max' ? "'max'" : S.speed},\n  theme: { ${vars.map(([k, v]) => `${/-/.test(k) ? `'${k}'` : k}: '${v}'`).join(', ')} },\n});\n\ndemo.addEventListener('episode', e => console.log(e.detail.return));\n\n// Change it later:\n// demo.enable('observation');  demo.disable('hud');\n// demo.setPolicy(obs => myNetwork(obs));`;
}
function sync() {
  $('env').value = S.env;
  $('w-camera').disabled = !S.widgets.includes('view');
  $('site').className = S.scheme;
  for (const [k, v] of Object.entries(theme())) el.style.setProperty('--gym-' + k, v);
  for (const b of $('tabs').children) b.setAttribute('aria-pressed', b.dataset.t === S.tab);
  $('out').textContent = code();
  $('hint').textContent =
    S.tab === 'js'
      ? 'Your page needs an element with id "demo". The code goes in a module script.'
      : S.tab === 'react'
        ? 'With Vite, add the gym-web packages to optimizeDeps.exclude for the dev server.'
        : {
            npm: 'These addresses work once the packages are published on npm.',
            github:
              'Replace YOUR-NAME with your GitHub name. The repo must be public, named gym-web and tagged 1.0.0.',
            self: 'Copy the gym-web folder to the top level of your site.',
          }[S.host];
  if (registry[S.env].family.name === 'Atari')
    $('hint').textContent +=
      ' Put the game files, such as breakout.bin, in the folder named by roms. Leave roms out to ask each visitor for the file.';
  try {
    localStorage.setItem(document.body.dataset.key, JSON.stringify(S));
  } catch {
    // Storage can be blocked; the page still works.
  }
  hot?.snapshot?.(() => S);
}
$('opts').onsubmit = (e) => e.preventDefault();
$('opts').oninput = $('host').oninput = (e) => {
  const id = e.target.id;
  if (id.startsWith('w-')) {
    S.widgets = WIDGETS.filter((w) => $('w-' + w).checked);
    el.widgets = S.widgets;
  } else {
    S[id] = e.target.value;
    if (id === 'env') el.envId = S.env;
    if (id === 'policy') {
      if (S.policy === 'manual' && !S.widgets.includes('actions')) {
        S.widgets = WIDGETS.filter((w) => w === 'actions' || S.widgets.includes(w));
        $('w-actions').checked = true;
        el.widgets = S.widgets;
      }
      el.policy = S.policy;
    }
    if (id === 'seed') el.seed = /^\d+$/.test(S.seed) ? S.seed : null;
    if (id === 'speed') el.speed = S.speed;
  }
  sync();
};
new MutationObserver(() => {
  if (el.envId !== S.env) {
    S.env = el.envId;
    sync();
  }
}).observe(el, { attributeFilter: ['env'] });
$('tabs').onclick = (e) => {
  if (e.target.dataset.t) {
    S.tab = e.target.dataset.t;
    sync();
  }
};
$('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText($('out').textContent);
    $('copy').textContent = 'Copied';
  } catch {
    $('copy').textContent = 'Select the code to copy';
  }
  setTimeout(() => ($('copy').textContent = 'Copy'), 1600);
};
sync();
