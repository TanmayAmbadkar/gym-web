// Small helpers for showing spaces, numbers and code as text.

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const fmt = (v) =>
  !Number.isFinite(v)
    ? String(v)
    : Math.abs(v) >= 1000
      ? v.toFixed(0)
      : Math.abs(v) >= 100
        ? v.toFixed(1)
        : v.toFixed(2);
export const spaced = (s) => s.replace(/([a-z])([A-Z])/g, '$1 $2').replace('-v', ' v');
export const list = (x) => (typeof x === 'number' ? [x] : x); // any observation or action as a list
export const zeroOf = (space) => (space.n ? 0 : new Float32Array(space.low.length));
export const kind = (s) =>
  s.n
    ? `one of ${s.n}`
    : s.spaces
      ? `${s.spaces.length} whole numbers`
      : `${s.shape.join(' × ')} × ${s.dtype}`;
export const sourceOf = (fn) => {
  const t = fn.toString();
  const pad = /\n( *)\}$/.exec(t)?.[1] ?? '';
  return t.replaceAll('\n' + pad, '\n');
};
/** An action as the environment takes it */
export const toAction = (a) => (typeof a === 'number' ? a : Float32Array.from(a));
