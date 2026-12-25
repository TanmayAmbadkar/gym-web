// NumPy arithmetic that affects the last digits of a result.
export const f32 = Math.fround;
export const id = (x) => x;

// numpy.add.reduce: plain loop under 8 items, 8 accumulators up to 128, then halves.
export function pairwise(a, rnd = id, o = 0, n = a.length) {
  if (n < 8) {
    let s = 0;
    for (let i = 0; i < n; i++) s = rnd(s + a[o + i]);
    return s;
  }
  if (n <= 128) {
    const r = Array.from({ length: 8 }, (_, k) => a[o + k]);
    let i = 8;
    for (; i < n - (n % 8); i += 8) for (let k = 0; k < 8; k++) r[k] = rnd(r[k] + a[o + i + k]);
    let s = rnd(
      rnd(rnd(r[0] + r[1]) + rnd(r[2] + r[3])) + rnd(rnd(r[4] + r[5]) + rnd(r[6] + r[7])),
    );
    for (; i < n; i++) s = rnd(s + a[o + i]);
    return s;
  }
  let h = n >> 1;
  h -= h % 8;
  return rnd(pairwise(a, rnd, o, h) + pairwise(a, rnd, o + h, n - h));
}
export const sumsq = (a) =>
  pairwise(
    a.map((x) => x * x),
    a instanceof Float32Array ? f32 : id,
  );
// python_float * array_sum keeps the array's dtype (NEP 50)
export const scaled = (w, s, a) => (a instanceof Float32Array ? f32(f32(w) * s) : w * s);
export const clip = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);
export const clipAll = (a, lo, hi) => a.map((x) => clip(x, lo, hi));
export const norm = (v) => {
  let s = 0;
  for (const x of v) s += x * x;
  return Math.sqrt(s);
};
export const sub = (a, b) => a.map((x, i) => x - b[i]);
export const concat = (parts) => {
  const out = new Float64Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
};
