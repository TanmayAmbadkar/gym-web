// <gym-env>: a Gymnasium environment as a custom element, with widgets you switch on and off.
//
//   <script type="module" src=".../gym-web/src/widget.js"></script>
//   <gym-env env="CartPole-v1" widgets="view hud controls"></gym-env>
//
// Add-ons such as gym-web-mujoco are separate scripts and may load before or after this one.
import * as gym from './index.js';
import { drawChart } from './widget/chart.js';
import { compile } from './widget/compile.js';
import { panels, shell } from './widget/markup.js';
import { drawNetwork } from './widget/network-view.js';
import { dragToOrbit } from './widget/pointer.js';
import { fmt, list, sourceOf, spaced, esc, toAction, zeroOf } from './widget/text.js';

/** Every widget, in the order it is laid out. */
export const WIDGETS = [
  'picker',
  'view',
  'hud',
  'camera',
  'controls',
  'policy',
  'code',
  'actions',
  'network',
  'observation',
  'reward',
];
export const DEFAULT_WIDGETS = ['view', 'hud', 'controls'];
export const POLICIES = ['demo', 'network', 'random', 'zero', 'manual', 'code'];

export { gym };
export class GymEnvElement extends HTMLElement {
  static observedAttributes = [
    'env',
    'widgets',
    'policy',
    'seed',
    'speed',
    'kwargs',
    'follow',
    'envs',
  ];
  #root = this.attachShadow({ mode: 'open' });
  #view = null;
  #fn = null;
  #custom = null;
  #codeText = {};
  #manual = [];
  #cells = [];
  #sliders = [];
  #choices = [];
  #labels = [];
  #playing = true;
  #visible = true;
  #started = false;
  #raf = 0;
  #prev = 0;
  #owed = 0;
  #hold = 0;
  #last = 0;
  #picked = 0;
  #hist = [];
  #ro = null;
  #io = null;
  #begun = false;
  #tick = (now) => {
    this.#raf = requestAnimationFrame(this.#tick);
    this.#frame(now);
  };
  #els = {};
  #make$ = 0;
  #off = null;
  #held = 0;
  #late = 0;
  #shown = null;
  #keys = new Set();
  env = null;
  observation = null;
  action = null;
  t = 0;
  episodeReturn = 0;
  reward = 0;
  ended = null;
  error = null;

  /* ---- attributes as properties ---- */
  get widgets() {
    const a = this.getAttribute('widgets');
    return a == null ? [...DEFAULT_WIDGETS] : a.split(/[\s,]+/).filter((w) => WIDGETS.includes(w));
  }
  set widgets(v) {
    this.setAttribute('widgets', [...v].join(' '));
  }
  enable(...names) {
    this.widgets = WIDGETS.filter((w) => names.includes(w) || this.widgets.includes(w));
  }
  disable(...names) {
    this.widgets = this.widgets.filter((w) => !names.includes(w));
  }
  get envId() {
    return this.getAttribute('env') || 'CartPole-v1';
  }
  set envId(v) {
    this.setAttribute('env', v);
  }
  get policy() {
    const p = this.getAttribute('policy');
    return this.#custom && !p ? 'custom' : POLICIES.includes(p) ? p : 'demo';
  }
  set policy(v) {
    if (typeof v === 'function') this.setPolicy(v);
    else this.setAttribute('policy', v);
  }
  get speed() {
    return this.getAttribute('speed') || '1';
  }
  set speed(v) {
    this.setAttribute('speed', v);
  }
  get seed() {
    const s = this.getAttribute('seed');
    return /^\d+$/.test(s ?? '') ? BigInt(s) : null;
  }
  set seed(v) {
    if (v == null) this.removeAttribute('seed');
    else this.setAttribute('seed', v);
  }
  get playing() {
    return this.#playing;
  }
  get renderer() {
    return this.#view;
  }

  /* ---- actions ---- */
  play() {
    this.#playing = true;
    this.#owed = 0;
    this.#label();
  }
  pause() {
    this.#playing = false;
    this.#label();
  }
  /** Use your own function: (observation, t, env) => an action. */
  setPolicy(fn) {
    this.#custom = fn;
    this.removeAttribute('policy');
    this.#usePolicy();
    this.#panels();
  }
  reset(seed = this.seed) {
    const e = this.env;
    if (!e) return;
    [this.observation] = e.reset(seed == null ? {} : { seed });
    if (seed != null) e.action_space.seed(seed);
    this.t = this.episodeReturn = this.reward = 0;
    this.ended = null;
    this.#hist = [];
    this.action = zeroOf(e.action_space);
    this.#held = this.#family.keys?.(e.spec)?.idle ?? this.#held;
    this.#paint(true);
  }
  /** One environment step. Pass an action, or leave it out to ask the policy. */
  step(action) {
    if (!this.env) return;
    if (this.ended) this.reset(null);
    this.action = action == null ? this.#act() : toAction(action);
    const [obs, reward, terminated, truncated, info] = this.env.step(this.action);
    this.observation = obs;
    this.reward = reward;
    this.episodeReturn += reward;
    this.t++;
    this.#hist.push(reward);
    if (this.#hist.length > 300) this.#hist.shift();
    this.#emit('step', {
      t: this.t,
      observation: obs,
      action: this.action,
      reward,
      terminated,
      truncated,
      info,
    });
    if (terminated || truncated) {
      this.ended = terminated ? 'Terminated' : 'Time limit';
      this.#hold = performance.now() + 900;
      this.#emit('episode', { return: this.episodeReturn, length: this.t, terminated, truncated });
    }
    return [obs, reward, terminated, truncated, info];
  }
  get #family() {
    return this.env?.spec.family;
  }
  get #turns() {
    return !!this.#family.turnBased;
  }
  #emit(type, detail) {
    this.dispatchEvent(new CustomEvent(type, { detail }));
  }

  /* ---- lifecycle ---- */
  connectedCallback() {
    if (this.#started) return;
    this.#started = true;
    this.#playing =
      !this.hasAttribute('paused') && !matchMedia('(prefers-reduced-motion:reduce)').matches;
    this.#shell();
    this.onkeydown ??= (e) => this.#key(e, true);
    this.onkeyup ??= (e) => this.#key(e, false);
    this.onblur ??= () => {
      if (this.#keys.size) {
        this.#keys.clear();
        this.#held = 0;
        this.#manual = this.#manual.map(() => 0);
      }
    };
    this.#off = gym.onRegister((changed) => {
      this.#options();
      if (!this.env && this.#begun && gym.registry[this.envId]) this.#make();
      else if (this.env && changed === this.envId) {
        if (this.policy === 'network') this.#usePolicy();
        this.#panels();
      }
    });
    let begun = false;
    const begin = () => {
      if (!begun) {
        begun = this.#begun = true;
        this.#make();
        this.#raf = requestAnimationFrame(this.#tick);
      }
    };
    // Off-screen elements neither load (with loading="lazy") nor simulate.
    this.#io = new IntersectionObserver(
      ([e]) => {
        this.#visible = e.isIntersecting;
        this.#prev = 0;
        if (e.isIntersecting) begin();
      },
      { rootMargin: '100px' },
    );
    this.#io.observe(this);
    if (this.getAttribute('loading') !== 'lazy') begin();
  }
  disconnectedCallback() {
    queueMicrotask(() => {
      if (!this.isConnected) this.#destroy();
    });
  }
  #destroy() {
    this.#make$++;
    this.#started = this.#begun = false;
    this.#off?.();
    clearTimeout(this.#late);
    cancelAnimationFrame(this.#raf);
    this.#io?.disconnect();
    this.#ro?.disconnect();
    this.#view?.destroy();
    this.#view = null;
    this.env?.close();
    this.env = null;
  }
  attributeChangedCallback(k, a, b) {
    if (!this.#started || a === b) return;
    if (k === 'widgets' || k === 'envs') {
      this.#shell();
      if (this.env) this.#mountView().catch((e) => this.#fail(e));
    } else if (!this.#begun)
      return; // read when loading starts
    else if (k === 'env' || k === 'kwargs') this.#make();
    else if (!this.env) return;
    else if (k === 'policy') {
      this.#usePolicy();
      this.#panels();
    } else if (k === 'seed') {
      this.reset();
      if (this.#els.seed) this.#els.seed.value = b ?? '';
    } else if (k === 'speed') {
      this.#owed = 0;
      if (this.#els.speed) this.#els.speed.value = b;
    } else if (k === 'follow') this.#follow();
  }
  #fail(e) {
    this.error = e;
    console.error(e);
    const l = this.#els.load;
    l.hidden = false;
    l.innerHTML = '<p role="alert"></p>';
    l.firstChild.textContent = e.message;
    this.dispatchEvent(new ErrorEvent('error', { error: e, message: e.message }));
  }
  /* Loads the engine if the environment needs one, then switches to it. The latest request wins. */
  async #make() {
    const n = ++this.#make$;
    const id = this.envId;
    clearTimeout(this.#late);
    try {
      const spec = gym.registry[id];
      if (!spec) {
        // its add-on may still be loading
        this.env?.close();
        this.env = null;
        this.#loading(`Waiting for ${gym.addonFor(id) ?? id}`);
        this.#late = setTimeout(
          () => {
            if (n === this.#make$) {
              const a = gym.addonFor(id);
              this.#fail(
                new Error(a ? `${id} needs the ${a} add-on.` : `Environment ${id} doesn't exist.`),
              );
            }
          },
          document.readyState === 'complete' ? 1500 : 8000,
        );
        return;
      }
      const slow = setTimeout(() => {
        if (n === this.#make$) this.#loading(`Loading ${spec.family.name ?? id}`);
      }, 60);
      const wasm = this.getAttribute('wasm');
      const roms = this.getAttribute('roms');
      try {
        await gym.init(id, {
          onProgress: (p) => {
            const b = this.#root.querySelector('progress');
            if (b) b.value = p;
          },
          ...(wasm ? { wasm: new URL(wasm, document.baseURI) } : {}),
          ...(roms ? { roms: new URL(roms, document.baseURI) } : {}),
        });
      } finally {
        clearTimeout(slow);
      }
      if (n !== this.#make$) return;
      const kw = JSON.parse(this.getAttribute('kwargs') || '{}');
      if (id === 'Pusher-v4') kw.force = true;
      const next = gym.make(id, kw);
      this.env?.close();
      this.env = next;
      this.error = null;
      this.#els.load.hidden = true;
      this.#picked = 0;
      this.#cells = [];
      this.#sliders = [];
      this.#manual = [...list(zeroOf(next.action_space))];
      this.#held = 0;
      this.#owed = 0;
      if (this.#els.pick) this.#els.pick.value = id;
      this.reset();
      this.#usePolicy();
      this.#panels();
      await this.#mountView();
      if (n === this.#make$) this.#emit('ready', { env: next });
    } catch (e) {
      if (n === this.#make$ && e.askFile) {
        this.env?.close();
        this.env = null;
        this.#ask(e);
      } else if (n === this.#make$) {
        this.env?.close();
        this.env = null;
        this.#fail(e);
      }
    }
  }
  /* An environment can ask the visitor for a file, such as a game cartridge. */
  #ask(e) {
    const l = this.#els.load;
    const { label, accept, take } = e.askFile;
    l.hidden = false;
    l.innerHTML = `<p role="status"></p><label class="file"><input type="file" multiple${accept ? ` accept="${esc(accept)}"` : ''}><span></span></label>`;
    l.querySelector('p').textContent = e.message;
    l.querySelector('span').textContent = label;
    l.querySelector('input').onchange = async (ev) => {
      try {
        await take([...ev.target.files]);
        this.#make();
      } catch (x) {
        this.#ask(Object.assign(x, { askFile: e.askFile }));
      }
    };
    this.#emit('needsfile', { env: this.envId });
  }
  #loading(text) {
    const l = this.#els.load;
    l.hidden = false;
    l.innerHTML = '<p></p><progress max="1" value="0"></progress>';
    l.firstChild.textContent = text;
  }
  /* Drawing code is fetched only when the view widget is on, and only the kind this environment uses. */
  async #mountView() {
    let cv = this.#els.gl;
    const drop = () => {
      this.#view?.destroy();
      this.#view = null;
    };
    if (!cv) return drop();
    const n = this.#make$;
    const View = await this.#family.View?.();
    if (n !== this.#make$ || this.#els.gl !== cv || !this.env) return;
    if (this.#view && (!(View && this.#view instanceof View) || this.#view.canvasElement !== cv)) {
      drop();
      const fresh = cv.cloneNode();
      cv.replaceWith(fresh);
      cv = this.#els.gl = fresh;
      dragToOrbit(cv, () => this.#view); // a canvas keeps its first context type
    }
    if (!View) return;
    if (!this.#view) {
      this.#view = new View(cv);
      this.#view.canvasElement = cv;
    }
    const hud = this.#root.querySelector('.hud');
    const stage = this.#els.stage;
    if (hud && this.#view.orbit) stage.append(hud);
    else if (hud) stage.after(hud); // flat games need their corners
    const cam = this.#root.querySelector('.cam');
    if (cam) cam.hidden = !this.#view.orbit;
    cv.style.cursor = this.#view.orbit ? '' : 'default';
    this.#view.load(this.env);
    this.#shown = this.env;
    this.#follow();
    this.#ro?.disconnect();
    this.#ro = new ResizeObserver(() => this.#fit());
    this.#ro.observe(cv.parentNode);
    this.#fit();
  }
  #redraw() {
    if (this.#shown === this.env) this.#view?.update();
  } // the view may still be switching
  #fit() {
    const s = this.#els.stage;
    if (this.#view && this.#shown === this.env && s?.clientWidth && s.clientHeight)
      this.#view.setSize(s.clientWidth, s.clientHeight);
  }
  #follow() {
    const on = this.getAttribute('follow') !== 'false';
    if (this.#view?.orbit) this.#view.follow = on;
    this.#els.follow?.setAttribute('aria-pressed', on);
  }

  /* ---- policy ---- */
  get #demo() {
    return this.#family.demo?.(this.env.spec) ?? (() => zeroOf(this.env.action_space));
  }
  #usePolicy() {
    const name = this.env?.spec.name;
    if (!name) return;
    this.#say('');
    const wanted = this.policy;
    if (wanted === 'custom') this.#fn = this.#custom;
    else if (wanted === 'code') {
      try {
        this.#fn = compile(this.#codeText[name] ?? sourceOf(this.#demo));
      } catch (e) {
        this.#fn = null;
        this.#say(e.message, e);
      }
    } else if (wanted === 'network') this.#useNetwork();
    else this.#fn = this.#demo;
  }
  /** Networks come from the gym-web-policies add-on, each loaded when first used. Until then the demo drives. */
  async #useNetwork() {
    const env = this.env;
    const id = this.envId;
    this.#fn = this.#demo;
    try {
      const load = gym.networks[id];
      if (!load) {
        if (document.readyState !== 'complete') return; // the add-on may still be loading
        throw new Error(`There is no network for ${id}. Load the gym-web-policies add-on.`);
      }
      const fn = await load(env);
      if (this.env !== env || this.policy !== 'network') return;
      this.#fn = fn;
      this.reset();
    } catch (e) {
      if (this.env === env && this.policy === 'network') this.#say(e.message, e);
    }
  }
  /** The policies to offer, as [name, title] */
  #policies(W) {
    const names = {
      custom: 'Site policy',
      demo: 'Demo',
      network: 'Network',
      random: 'Random',
      zero: 'Zero',
      manual: this.env.action_space.n ? 'You' : 'Sliders',
      code: 'Code',
    };
    const offered = {
      custom: !!this.#custom,
      network: !!gym.networks[this.envId],
      manual: W.has('actions'),
      code: W.has('code'),
    };
    return Object.entries(names).filter(([p]) => offered[p] ?? true);
  }
  #say(msg, e) {
    this.policyError = msg;
    if (this.#els.err) this.#els.err.textContent = msg;
    if (e) this.#emit('policyerror', { error: e });
  }
  #act() {
    const space = this.env.action_space;
    const p = this.policy;
    if (p === 'random') return space.sample();
    if (p === 'manual') return space.n ? this.#held : Float32Array.from(this.#manual);
    if (p === 'zero' || !this.#fn) return zeroOf(space);
    try {
      const a = Array.from(list(this.#fn(this.observation, this.t, this.env) ?? []), Number);
      if (space.n) {
        if (a.length !== 1 || !space.contains(a[0]))
          throw new Error(
            `The policy must return a whole number from 0 to ${space.n - 1}; it returned ${a.join(', ') || 'nothing'}.`,
          );
        return a[0];
      }
      const { low, high } = space;
      const n = low.length;
      if (a.length !== n || a.some(Number.isNaN))
        throw new Error(
          `The policy must return ${n} number${n > 1 ? 's' : ''}; it returned ${a.length}${a.some(Number.isNaN) ? ' with NaN' : ''}.`,
        );
      return Float32Array.from(a, (x, i) => Math.max(low[i], Math.min(high[i], x)));
    } catch (e) {
      this.#fn = null;
      this.#say(e.message, e);
      if (!this.#els.err) console.error(e);
      return zeroOf(space);
    }
  }
  /* A visitor's choice in a Discrete environment. Turn-based games move at once; others hold the action. */
  #choose(a) {
    this.#held = a;
    if (this.policy !== 'manual') {
      this.policy = 'manual';
      this.#root.querySelector(`[data-a="${a}"]`)?.focus();
    } // the panel was redrawn
    if (this.#turns && this.ended)
      this.reset(null); // a finished game deals again first
    else if (this.#turns) this.step();
    this.#paint(true);
  }
  #key(e, down) {
    if (
      !(this.env?.action_space.n || this.#family?.combo) ||
      this.policy !== 'manual' ||
      /^(INPUT|TEXTAREA|SELECT)$/.test(e.composedPath()[0].tagName)
    )
      return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (this.#family.combo) {
      // several keys at once, such as up + fire
      if (down) this.#keys.add(e.key);
      else this.#keys.delete(e.key);
      const a = this.#family.combo(this.env, this.#keys, e.key);
      if (Array.isArray(a)) {
        e.preventDefault();
        this.#manual = a;
        this.#paint(true);
      } else if (a != null) {
        e.preventDefault();
        if (a !== this.#held) this.#choose(a);
      }
      return;
    }
    const K = this.#family.keys?.(this.env.spec);
    const a = K?.[e.key];
    if (a == null) return;
    e.preventDefault();
    if (down) this.#choose(a);
    else if (K.idle != null && this.#held === a) this.#held = K.idle;
  }

  /* ---- drawing ---- */
  #shell() {
    this.#root.innerHTML = shell(new Set(this.widgets), {
      loaded: !!this.env,
      seed: this.seed ?? '',
    });
    const E = (this.#els = Object.fromEntries(
      [...this.#root.querySelectorAll('[data-e]')].map((e) => [e.dataset.e, e]),
    ));
    if (E.pick) {
      this.#options();
      E.pick.onchange = () => (this.envId = E.pick.value);
    }
    if (E.play) {
      E.play.onclick = () => (this.#playing ? this.pause() : this.play());
      E.one.onclick = () => {
        this.pause();
        this.step();
        this.#paint(true);
      };
      E.reset.onclick = () => {
        this.reset();
        if (this.#shown === this.env) this.#view?.resetCamera?.();
      };
      E.seed.onchange = () =>
        (this.seed = /^\d+$/.test(E.seed.value.trim()) ? E.seed.value.trim() : null);
      E.speed.value = this.speed;
      E.speed.onchange = () => (this.speed = E.speed.value);
    }
    if (E.follow) {
      E.follow.onclick = () => this.setAttribute('follow', this.getAttribute('follow') === 'false');
      E.recam.onclick = () => this.#shown === this.env && this.#view?.resetCamera?.();
      this.#follow();
    }
    if (E.gl) dragToOrbit(E.gl, () => this.#view);
    this.#label();
    this.#panels();
  }
  #options() {
    const p = this.#els.pick;
    if (!p) return;
    const only = this.getAttribute('envs')?.split(/[\s,]+/);
    const G = {};
    for (const s of Object.values(gym.registry))
      if (only ? only.includes(s.id) : s.listed || s.id === this.envId)
        (G[s.family.name ?? 'Other'] ??= []).push(s.id);
    p.innerHTML = Object.entries(G)
      .map(
        ([g, l]) =>
          `<optgroup label="${esc(g)}">${l.map((i) => `<option value="${esc(i)}">${esc(spaced(i))}</option>`).join('')}</optgroup>`,
      )
      .join('');
    p.value = this.envId;
  }
  #label() {
    if (this.#els.play) this.#els.play.textContent = this.#playing ? 'Pause' : 'Play';
  }
  #panels() {
    const e = this.env;
    const box = this.#els.panels;
    if (!e || !box) return;
    const W = new Set(this.widgets);
    const { low, n: choices } = e.action_space;
    const size = list(this.observation).length;
    const big = size > 30;
    const name = e.spec.name;
    const labels = this.#family.labels?.(e) ?? {
      observation: [['Values', Array.from({ length: size }, (_, i) => `${i}`)]],
      actions: Array.from({ length: choices ?? low.length }, (_, i) => `${i}`),
    };
    this.#labels = labels.observation.flatMap((g) => g[1]);
    box.innerHTML = panels(W, {
      env: e,
      labels,
      size,
      policy: this.policy,
      policies: this.#policies(W),
      code: W.has('code') ? (this.#codeText[name] ?? sourceOf(this.#demo)) : '',
      error: this.policyError ?? '',
      sliders: this.#manual,
    });
    for (const k of ['err', 'cell', 'chart', 'net', 'netinfo'])
      this.#els[k] = box.querySelector(`[data-e=${k}]`);
    this.#sliders = [...box.querySelectorAll('.act input')];
    this.#choices = [...box.querySelectorAll('[data-a]')];
    this.#cells = [...box.querySelectorAll(big ? '.cells i' : '.rows b')];
    const text = box.querySelector('textarea');
    if (text) text.oninput = () => (this.#codeText[name] = text.value);
    box.oninput = (ev) => {
      const i = ev.target.dataset?.i;
      if (i != null) {
        this.#manual[i] = +ev.target.value;
        this.#paint(true);
      }
    };
    box.onclick = (ev) => {
      const p = ev.target.dataset?.p;
      const c = this.#cells.indexOf(ev.target);
      const a = ev.target.dataset?.a;
      if (a != null) return this.#family.combo && ev.detail ? undefined : this.#choose(+a);
      if (p) {
        if (p === 'manual' && choices) this.#held = this.action;
        else if (p === 'manual') this.#manual = [...this.action];
        if (p === 'custom') this.removeAttribute('policy');
        else this.policy = p;
      } else if (ev.target.dataset && 'run' in ev.target.dataset) {
        if (this.policy === 'code') {
          this.#usePolicy();
          this.#panels();
        } else this.policy = 'code';
        this.reset();
        this.play();
      } else if (big && c >= 0) {
        this.#picked = c;
        this.#paint(true);
      }
    };
    if (this.#family.combo)
      for (const b of this.#choices) {
        // on a phone, hold a button like a joystick
        b.style.touchAction = 'none';
        b.onpointerdown = (ev) => {
          ev.preventDefault();
          b.setPointerCapture?.(ev.pointerId);
          const a = +b.dataset.a;
          if (this.policy !== 'manual') {
            this.#held = a;
            this.policy = 'manual';
          } else this.#held = a;
          this.#paint(true);
        };
        b.onpointerup = b.onpointercancel = () => {
          this.#held = 0;
          this.#paint(true);
        };
      }
    this.#paint(true);
  }
  #paint(force) {
    const E = this.#els;
    const now = performance.now();
    const o = list(this.observation ?? []);
    if (!this.env || !o.length) return;
    if (E.step) {
      E.step.textContent = this.t;
      E.rew.textContent = fmt(this.reward);
      E.ret.textContent = fmt(this.episodeReturn);
      E.end.textContent = this.ended ?? '';
    }
    if (!force && now - this.#last < 90) return;
    this.#last = now;
    const man = this.policy === 'manual';
    const whole = !this.env.observation_space.low;
    this.#choices.forEach((b, i) =>
      b.setAttribute(
        'aria-pressed',
        i === (man && !this.#turns ? this.#held : this.action) &&
          (this.t > 0 || (man && !this.#turns)),
      ),
    );
    this.#sliders.forEach((s, i) => {
      const v = man ? this.#manual[i] : this.action[i];
      s.value = v;
      s.nextElementSibling.textContent = fmt(v);
    });
    if (o.length > 1000) {
      /* an image */
    } else if (o.length > 30) {
      this.#cells.forEach((c, i) => {
        const v = Math.tanh(o[i] / 2);
        c.style.background = `color-mix(in srgb,var(${v < 0 ? '--_neg' : '--_accent'}) ${Math.round(Math.abs(v) * 100)}%,var(--_panel))`;
        c.classList.toggle('on', i === this.#picked);
      });
      if (E.cell)
        E.cell.textContent = `${this.#labels[this.#picked]}: ${o[this.#picked].toPrecision(5)}`;
    } else this.#cells.forEach((c, i) => (c.textContent = whole ? o[i] : o[i].toFixed(3)));
    if (E.net) {
      E.netinfo.textContent = this.#fn?.network?.summary ?? 'none in use';
      drawNetwork(E.net, this.#fn?.network);
    }
    if (E.chart) drawChart(E.chart, this.#hist);
  }
  /* Seconds per step: the environment's own clock if it has one, otherwise the frame rate Gymnasium plays at. */
  get #dt() {
    return this.#family.realTime ? this.env.unwrapped.dt : 1 / this.env.metadata.render_fps;
  }
  #frame(now) {
    if (!this.env || !this.#visible) return;
    const gap = this.#prev ? Math.min(0.1, (now - this.#prev) / 1000) : 0;
    this.#prev = now;
    if (this.#playing) {
      if (this.ended && now > this.#hold) this.reset(null);
      const stop = performance.now() + 10;
      const max = this.speed === 'max';
      const dt = this.#dt;
      if (this.#turns && this.policy === 'manual') {
        this.#redraw();
        return this.#paint();
      } // waits for the visitor
      if (max) while (this.#playing && !this.ended && performance.now() < stop) this.step();
      else {
        this.#owed = Math.min(this.#owed + gap * (+this.speed || 1), Math.max(0.25, dt));
        while (this.#playing && this.env && !this.ended && this.#owed >= dt) {
          this.step();
          this.#owed -= dt;
          if (performance.now() > stop) {
            this.#owed = 0;
            break;
          }
        }
      }
      if (max && this.ended) this.#hold = 0;
    }
    if (this.env) {
      this.#redraw();
      this.#paint();
    }
  }
}
if (!customElements.get('gym-env')) customElements.define('gym-env', GymEnvElement);

/** Create an element from script: createGym('#here', { env: 'CartPole-v1', widgets: ['view'], policy: fn }). */
export function createGym(
  target,
  {
    env,
    widgets,
    policy,
    seed,
    speed,
    kwargs,
    envs,
    follow,
    paused,
    wasm,
    roms,
    loading,
    theme = {},
  } = {},
) {
  const el = document.createElement('gym-env');
  const set = (k, v) => v != null && el.setAttribute(k, v);
  set('env', env);
  set('widgets', widgets?.join(' '));
  set('seed', seed);
  set('speed', speed);
  set('kwargs', kwargs && JSON.stringify(kwargs));
  set('envs', envs?.join(' '));
  set('follow', follow);
  set('wasm', wasm);
  set('roms', roms);
  set('loading', loading);
  if (paused) el.setAttribute('paused', '');
  for (const [k, v] of Object.entries(theme)) el.style.setProperty(`--gym-${k}`, v);
  if (policy) el.policy = policy;
  const at = typeof target === 'string' ? document.querySelector(target) : target;
  if (!at) throw new Error(`createGym: nothing matches ${target}`);
  at.append(el);
  return el;
}
