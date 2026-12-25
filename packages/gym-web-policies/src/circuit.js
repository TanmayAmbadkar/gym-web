// Turns a rule written with sums, clips and comparisons into the weights of an ordinary ReLU network.
// That is how the hand-made networks here were built: nothing in them was learned.
import { Network } from './network.js';

/** A weighted sum of units plus a constant. */
class Signal {
  constructor(terms = new Map(), constant = 0) {
    this.terms = terms;
    this.constant = constant;
  }
  plus(other, scale = 1) {
    if (typeof other === 'number') return new Signal(this.terms, this.constant + other * scale);
    const terms = new Map(this.terms);
    for (const [unit, w] of other.terms) terms.set(unit, (terms.get(unit) ?? 0) + w * scale);
    return new Signal(terms, this.constant + other.constant * scale);
  }
  minus(other) {
    return this.plus(other, -1);
  }
  times(k) {
    return new Signal(new Map([...this.terms].map(([u, w]) => [u, w * k])), this.constant * k);
  }
  /** The layer this signal can first be read from */
  get depth() {
    return Math.max(0, ...[...this.terms.keys()].map((u) => u.depth));
  }
}

const unit = (depth, of) => new Signal(new Map([[{ depth, of }, 1]]));

/** n input signals */
export const inputs = (n) => Array.from({ length: n }, (_, index) => unit(0, index));

export const constant = (c) => new Signal(new Map(), c);

/** max(0, x): the one nonlinear part. Everything below is made of it. */
export const relu = (x) => unit(x.depth + 1, x);

export const max = (a, b) => b.plus(relu(a.minus(b)));
export const min = (a, b) => a.minus(relu(a.minus(b)));
export const clip = (x, low, high) =>
  relu(x.plus(-low))
    .minus(relu(x.plus(-high)))
    .plus(low);
export const abs = (x) => relu(x).plus(relu(x.times(-1)));

/** x where off is 0, and 0 where off is 1. Right for |x| up to the limit. */
export const unless = (x, off, limit = 100) =>
  relu(x.minus(off.times(limit))).minus(relu(x.times(-1).minus(off.times(limit))));

/** 0 below the threshold, 1 above it, with a steep ramp of the given width between */
export const above = (x, threshold, width = 1e-3) =>
  clip(x.plus(-threshold).times(1 / width), 0, 1);

/** The straight-line graph through the points [[x, y], ...] in order of x */
export function graph(x, points) {
  const slope = (i) => (points[i + 1][1] - points[i][1]) / (points[i + 1][0] - points[i][0]);
  let y = constant(points[0][1]);
  for (let i = 0; i < points.length - 1; i++) {
    const bend = i ? slope(i) - slope(i - 1) : slope(0);
    y = y.plus(relu(x.plus(-points[i][0])).times(bend));
  }
  return y;
}

/** Collects output signals into layers. A signal needed further on is copied from layer to layer. */
export function build(inputCount, outputs, options) {
  const depth = Math.max(...outputs.map((o) => o.depth));
  const layers = Array.from({ length: depth }, () => []); // units of each hidden layer
  const known = Array.from({ length: depth + 1 }, () => new Map());

  /** Where unit u can be read at a layer: a list of [index there, weight] */
  const at = (u, level) => {
    if (level === 0) return [[u.of, 1]];
    if (!known[level].has(u)) {
      const add = (signal) => layers[level - 1].push(signal) - 1;
      const self = new Signal(new Map([[u, 1]]));
      let where;
      if (u.depth === level) where = [[add(u.of), 1]];
      else if (u.depth === 0 && level === 1)
        where = [
          [add(self), 1],
          [add(self.times(-1)), -1],
        ];
      else if (u.depth === 0) where = carry(u, level, add);
      else where = [[add(self), 1]];
      known[level].set(u, where);
    }
    return known[level].get(u);
  };
  /** An input travels as two units, its positive and its negative part. */
  const carry = (u, level, add) => at(u, level - 1).map(([index, w]) => [add({ copy: index }), w]);

  const wire = (signals, level, size) => {
    const weights = new Float32Array(size() * signals.length);
    signals.forEach((signal, j) => {
      if ('copy' in signal) weights[signal.copy * signals.length + j] = 1;
      else
        for (const [u, w] of signal.terms)
          for (const [i, k] of at(u, level)) weights[i * signals.length + j] += w * k;
    });
    return { weights, bias: Float32Array.from(signals, (s) => s.constant ?? 0) };
  };

  // From the output back, so each layer is complete before the one before it is wired.
  for (const o of outputs) for (const u of o.terms.keys()) at(u, depth);
  for (let level = depth; level > 1; level--)
    for (let j = 0; j < layers[level - 1].length; j++) {
      const signal = layers[level - 1][j];
      if (!('copy' in signal)) for (const u of signal.terms.keys()) at(u, level - 1);
    }

  const sizes = [inputCount, ...layers.map((l) => l.length), outputs.length];
  const all = [...layers, outputs].map((signals, level) => ({
    inputs: sizes[level],
    outputs: sizes[level + 1],
    ...wire(signals, level, () => sizes[level]),
    activation: level === depth ? 'linear' : 'relu',
  }));
  return new Network({ layers: all, ...options });
}
