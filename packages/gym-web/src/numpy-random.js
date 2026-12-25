// Bit-exact port of numpy.random.Generator(PCG64(SeedSequence(seed))) for the calls Gymnasium makes.
import { KI, WI, FI } from './ziggurat-tables.js';

const bytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)).buffer;
const ki = new BigUint64Array(bytes(KI));
const wi = new Float64Array(bytes(WI));
const fi = new Float64Array(bytes(FI));
const NOR_R = 3.654152885361009;
const NOR_INV_R = 0.2736612373297583;
const M64 = (1n << 64n) - 1n;
const M128 = (1n << 128n) - 1n;
const PCG_MULT = 47026247687942121848144207491837523525n;

/** numpy.random.SeedSequence(seed).generate_state(n): 32-bit words */
export function generate_state(seed, n) {
  const words = [];
  let s = BigInt(seed);
  if (s < 0n) throw new RangeError(`Seed must be greater or equal to zero, actual value: ${seed}`);
  do {
    words.push(Number(s & 0xffffffffn));
    s >>= 32n;
  } while (s);
  let h = 0x43b0d7e5;
  const hashmix = (v) => {
    v = v ^ h;
    h = Math.imul(h, 0x931e8875);
    v = Math.imul(v, h);
    return (v ^ (v >>> 16)) >>> 0;
  };
  const mix = (x, y) => {
    const r = (Math.imul(0xca01f9dd, x) - Math.imul(0x4973f715, y)) | 0;
    return (r ^ (r >>> 16)) >>> 0;
  };
  const pool = [0, 1, 2, 3].map((i) => hashmix(words[i] ?? 0));
  for (let a = 0; a < 4; a++)
    for (let b = 0; b < 4; b++) if (a !== b) pool[b] = mix(pool[b], hashmix(pool[a]));
  for (let a = 4; a < words.length; a++)
    for (let b = 0; b < 4; b++) pool[b] = mix(pool[b], hashmix(words[a]));
  h = 0x8b51f9dd;
  const out = [];
  for (let i = 0; i < n; i++) {
    let v = pool[i % 4] ^ h;
    h = Math.imul(h, 0x58f38ded);
    v = Math.imul(v, h);
    out.push((v ^ (v >>> 16)) >>> 0);
  }
  return out;
}
/** ... .generate_state(4, uint64) */
function seedState(seed) {
  const w = generate_state(seed, 8).map(BigInt);
  return [0, 2, 4, 6].map((i) => w[i] | (w[i + 1] << 32n));
}
/** Fresh entropy, as SeedSequence(None) takes from the system */
export const entropy = () =>
  crypto.getRandomValues(new Uint32Array(4)).reduce((s, v) => (s << 32n) | BigInt(v), 0n);

export class Generator {
  constructor(seed) {
    const [a, b, c, d] = seedState(seed);
    this.inc = ((((c << 64n) | d) << 1n) | 1n) & M128;
    this.state = 0n;
    this._half = null;
    this.advance();
    this.state = (this.state + ((a << 64n) | b)) & M128;
    this.advance();
  }
  advance() {
    this.state = (this.state * PCG_MULT + this.inc) & M128;
  }
  uint64() {
    this.advance();
    const hi = this.state >> 64n;
    const x = hi ^ (this.state & M64);
    const r = hi >> 58n;
    return ((x >> r) | (x << (64n - r))) & M64;
  }
  /** Generator.random() */
  random() {
    return Number(this.uint64() >> 11n) * (1 / 9007199254740992);
  }
  uint32() {
    if (this._half !== null) {
      const h = this._half;
      this._half = null;
      return h;
    }
    const x = this.uint64();
    this._half = x >> 32n;
    return x & 0xffffffffn;
  }
  /** Generator.integers(n) for 1 <= n < 2**32: Lemire's method on the buffered 32-bit stream */
  integers(n) {
    if (n === 1) return 0;
    const N = BigInt(n);
    let m = this.uint32() * N;
    if ((m & 0xffffffffn) < N) {
      const floor = (0x100000000n - N) % N;
      while ((m & 0xffffffffn) < floor) m = this.uint32() * N;
    }
    return Number(m >> 32n);
  }
  /** Generator.choice(items) or Generator.choice(items, p=p) */
  choice(items, p) {
    if (!p) return items[this.integers(items.length)];
    const cdf = [];
    p.reduce((s, x, i) => (cdf[i] = s + x), 0);
    const u = this.random();
    const end = cdf[cdf.length - 1];
    const i = cdf.findIndex((c) => c / end > u);
    return items[i];
  }
  /** Generator.uniform(low, high, size); low and high are numbers or arrays */
  uniform(low, high, size) {
    const n = size ?? low.length;
    const out = new Float64Array(n);
    const arr = typeof low !== 'number';
    for (let i = 0; i < n; i++) {
      const l = arr ? low[i] : low;
      const h = arr ? high[i] : high;
      out[i] = l + (h - l) * this.random();
    }
    return out;
  }
  /** Generator.standard_normal(size) */
  standard_normal(size) {
    return Float64Array.from({ length: size }, () => this.normal1());
  }
  normal1() {
    for (;;) {
      let r = this.uint64();
      const idx = Number(r & 0xffn);
      r >>= 8n;
      const rabs = (r >> 1n) & 0x000fffffffffffffn;
      let x = Number(rabs) * wi[idx];
      if (r & 1n) x = -x;
      if (rabs < ki[idx]) return x;
      if (idx === 0) {
        for (;;) {
          const xx = -NOR_INV_R * Math.log1p(-this.random());
          const yy = -Math.log1p(-this.random());
          if (yy + yy > xx * xx) return (rabs >> 8n) & 1n ? -(NOR_R + xx) : NOR_R + xx;
        }
      } else if ((fi[idx - 1] - fi[idx]) * this.random() + fi[idx] < Math.exp(-0.5 * x * x))
        return x;
    }
  }
}

/** gymnasium.utils.seeding.np_random */
export function np_random(seed) {
  if (seed == null) seed = entropy();
  return [new Generator(seed), seed];
}
