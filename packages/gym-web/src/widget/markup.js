// The element's HTML. Everything that varies with the page goes through esc().
import { CSS } from './styles.js';
import { esc, kind } from './text.js';

const SPEEDS = [
  ['0.25', '¼×'],
  ['1', 'Real time'],
  ['4', '4×'],
  ['max', 'Flat out'],
];

/** The frame: menu, picture, score and controls. W is the set of widgets that are on. */
export function shell(W, { loaded, seed }) {
  const hud = W.has('hud')
    ? '<div class="hud" part="hud"><div><span>Step</span><b data-e="step">0</b></div><div><span>Reward</span><b data-e="rew">0</b></div><div><span>Return</span><b data-e="ret">0</b></div><span class="end" role="status" data-e="end"></span></div>'
    : '';
  const load = `<div class="load${W.has('view') ? '' : ' in'}" data-e="load" ${loaded ? 'hidden' : ''}><p>Loading</p><progress max="1" value="0"></progress></div>`;
  return (
    `<style>${CSS}</style>` +
    (W.has('picker')
      ? `<div class="bar" part="picker"><label>Environment <select data-e="pick"></select></label></div>`
      : '') +
    (W.has('view')
      ? `<div class="stage" part="view" data-e="stage" tabindex="0"><canvas class="gl" data-e="gl" aria-label="The environment. In 3D, drag to turn and pinch or Ctrl-scroll to zoom."></canvas>${hud}${W.has('camera') ? '<div class="cam" part="camera"><button data-e="follow">Follow</button><button data-e="recam">Reset view</button></div>' : ''}${load}</div>`
      : load + hud) +
    (W.has('controls')
      ? `<div class="bar" part="controls"><button class="main" data-e="play"></button><button data-e="one">Step</button><button data-e="reset">Reset</button><label>Seed <input class="seed" data-e="seed" inputmode="numeric" placeholder="random" value="${seed}"></label><label>Speed <select data-e="speed">${SPEEDS.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></label></div>`
      : '') +
    '<div class="panels" part="panels" data-e="panels"></div>'
  );
}

/** The panels under the picture. policies is a list of [name, title]; sliders holds the manual action. */
export function panels(W, { env, labels, size, policy, policies, code, error, sliders }) {
  const { low, high, n: choices } = env.action_space;
  const big = size > 30;
  const image = size > 1000;
  let h = '';
  if (W.has('policy') || W.has('code')) {
    h +=
      `<section part="policy"><h3>Policy</h3>${W.has('policy') ? `<div style="display:flex;flex-wrap:wrap;gap:6px">${policies.map(([p, title]) => `<button data-p="${p}" aria-pressed="${p === policy}">${title}</button>`).join('')}</div>` : ''}` +
      (W.has('code')
        ? `<textarea part="code" spellcheck="false" autocapitalize="off" aria-label="Policy code">${esc(code)}</textarea><div><button class="main" data-run>Run code</button></div>`
        : '') +
      `<p class="err" role="alert" data-e="err">${esc(error)}</p></section>`;
  }
  if (W.has('actions'))
    h += `<section part="actions"><h3>Actions <small>${kind(env.action_space)}</small></h3>${
      choices
        ? `<div class="pick">${labels.actions.map((n, i) => `<button data-a="${i}">${esc(n)}</button>`).join('')}</div>`
        : `<div>${labels.actions.map((n, i) => `<label class="act"><span>${esc(n)}</span><input type="range" min="${low[i]}" max="${high[i]}" step="0.01" value="${sliders[i]}" data-i="${i}" ${policy === 'manual' ? '' : 'disabled'}><output></output></label>`).join('')}</div>`
    }</section>`;
  if (W.has('observation')) {
    const G = labels.observation;
    h += `<section part="observation"><h3>Observation <small>${kind(env.observation_space)}</small></h3>${image ? '<p class="g">The picture itself, as raw pixels. Set obs_type to ram for the console\'s 128 bytes of memory.</p>' : big ? '<p data-e="cell"></p>' : ''}${image ? '' : G.map(([g, l]) => `<p class="g">${g} (${l.length})</p><div class="${big ? 'cells' : 'rows'}">${l.map((n) => (big ? `<i title="${esc(n)}"></i>` : `<div><span>${esc(n)}</span><b></b></div>`)).join('')}</div>`).join('')}</section>`;
  }
  if (W.has('network'))
    h += `<section part="network"><h3>Network <small data-e="netinfo"></small></h3><canvas class="net" data-e="net" role="img" aria-label="The network's units, brighter when more active"></canvas></section>`;
  if (W.has('reward'))
    h += `<section part="reward"><h3>Reward per step</h3><canvas class="chart" data-e="chart" aria-label="Reward for the last 300 steps"></canvas></section>`;
  return h;
}
