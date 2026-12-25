// gymnasium.spaces: Box, Discrete and Tuple.
import { np_random } from './numpy-random.js';

class Space {
  _rng = null;
  get np_random() {
    return (this._rng ??= np_random()[0]);
  }
  seed(seed) {
    let s;
    [this._rng, s] = np_random(seed);
    return s;
  }
}

export class Box extends Space {
  constructor(low, high, shape, dtype) {
    super();
    const A = { float32: Float32Array, uint8: Uint8Array }[dtype] ?? Float64Array;
    const n = shape.reduce((a, b) => a * b, 1);
    this.low = typeof low === 'number' ? new A(n).fill(low) : A.from(low);
    this.high = typeof high === 'number' ? new A(n).fill(high) : A.from(high);
    this.shape = shape;
    this.dtype = dtype;
    this._A = A;
  }
  sample() {
    const lo = Array.from(this.low, Number.isFinite);
    const hi = Array.from(this.high, Number.isFinite);
    const g = this.np_random;
    const whole = +(this.dtype === 'uint8');
    const out = new this._A(lo.length);
    if (lo.some((b, i) => b !== hi[i]))
      throw new Error('Box.sample: half-bounded boxes are not supported');
    lo.forEach((b, i) => {
      if (!b) out[i] = g.normal1();
    }); // NumPy draws the unbounded entries first
    lo.forEach((b, i) => {
      if (b) out[i] = this.low[i] + (this.high[i] + whole - this.low[i]) * g.random();
    }); // Uint8Array rounds down
    return out;
  }
  contains(x) {
    return (
      x?.length === this.low.length &&
      Array.prototype.every.call(x, (v, i) => v >= this.low[i] && v <= this.high[i])
    );
  }
  toString() {
    const n = (v) => {
      if (this.dtype === 'uint8') return String(v);
      if (Math.abs(v) === Infinity) return v > 0 ? 'inf' : '-inf';
      v = +v.toPrecision(this.dtype === 'float32' ? 7 : 16);
      return Number.isInteger(v) ? v.toFixed(1) : String(v);
    };
    const r = (a) => (a.every((v) => v === a[0]) ? n(a[0]) : `[${[...a].map(n).join(' ')}]`);
    return `Box(${r(this.low)}, ${r(this.high)}, (${this.shape.join(', ')}${this.shape.length === 1 ? ',' : ''}), ${this.dtype})`;
  }
}

export class Discrete extends Space {
  constructor(n) {
    super();
    this.n = n;
    this.dtype = 'int64';
    this.shape = [];
  }
  /** With a mask (1 = allowed), samples among the allowed values. */
  sample(mask) {
    if (!mask) return this.np_random.integers(this.n);
    const ok = [...mask.keys()].filter((i) => mask[i] === 1);
    return ok.length ? this.np_random.choice(ok) : 0;
  }
  contains(x) {
    return Number.isInteger(x) && x >= 0 && x < this.n;
  }
  toString() {
    return `Discrete(${this.n})`;
  }
}

export class Tuple extends Space {
  constructor(spaces) {
    super();
    this.spaces = spaces;
  }
  seed() {
    throw new Error('Tuple.seed is not supported; seed the parts in .spaces');
  }
  sample() {
    return this.spaces.map((s) => s.sample());
  }
  contains(x) {
    return x?.length === this.spaces.length && this.spaces.every((s, i) => s.contains(x[i]));
  }
  toString() {
    return `Tuple(${this.spaces.join(', ')})`;
  }
}
