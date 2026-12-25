const ACTIVATIONS = {
  relu: (x) => Math.max(0, x),
  tanh: Math.tanh,
  linear: (x) => x,
};

/**
 * A feed-forward network that picks actions.
 *
 * - `input.pick`: which observation entries to use, in order (default: all)
 * - `input.encode`: per entry, `null` to pass the number on or `n` to turn 0..n-1 into n switches
 * - `layers`: `{ inputs, outputs, weights, bias, activation }`, where weight [i * outputs + j] joins input i to unit j
 * - `memory`: starting values of extra inputs that the network sets for itself: its last outputs come back as
 *   the last inputs of the next step
 * - `output`: `'argmax'` for whole-number actions, or `{ low, high }` to clip to
 */
export class Network {
  constructor({ input = {}, layers, output, conv = null, memory = [] }) {
    this.input = input;
    this.layers = layers;
    this.output = output;
    this.conv = conv;
    this.start = memory;
    this.memory = memory;
    /** What every unit last computed: the input first, the output last */
    this.activations = null;
  }

  /** How many weights and biases it has */
  get parameters() {
    const total = this.layers.reduce((n, l) => n + l.weights.length + l.bias.length, 0);
    return total + (this.conv ? this.conv.filters.length + this.conv.bias.length : 0);
  }

  /** Layer sizes, such as "4 → 2" */
  get summary() {
    return [this.layers[0].inputs, ...this.layers.map((l) => l.outputs)].join(' → ');
  }

  /** The weight from one unit to another in the next layer */
  weight(layer, from, to) {
    const { weights, outputs } = this.layers[layer];
    return weights[from * outputs + to];
  }

  /** Forgets the last episode. */
  reset() {
    this.memory = this.start;
  }

  /** Runs the network and returns its raw outputs. */
  forward(observation) {
    const seen = this.conv ? convolve(observation, this.conv) : this.#encode(observation);
    let x = [...seen, ...this.memory];
    this.activations = [x];
    for (const layer of this.layers) {
      x = dense(x, layer);
      this.activations.push(x);
    }
    if (!this.memory.length) return x;
    this.memory = x.slice(-this.memory.length);
    return x.slice(0, -this.memory.length);
  }

  /** The action for an observation: a whole number, or one number per motor */
  act(observation) {
    const y = this.forward(observation);
    if (this.output === 'argmax') return y.indexOf(Math.max(...y));
    const { low, high } = this.output;
    return y.map((v, i) => Math.min(high[i], Math.max(low[i], v)));
  }

  #encode(observation) {
    const { pick, encode } = this.input;
    let x = typeof observation === 'number' ? [observation] : Array.from(observation, Number);
    if (pick) x = pick.map((i) => x[i]);
    if (!encode) return x;
    return x.flatMap((v, i) =>
      encode[i] === null ? [v] : Array.from({ length: encode[i] }, (_, k) => +(k === v)),
    );
  }
}

function dense(x, { inputs, outputs, weights, bias, activation }) {
  if (x.length !== inputs) throw new Error(`The network expects ${inputs} inputs, not ${x.length}`);
  const y = Array.from(bias);
  for (let i = 0; i < inputs; i++) {
    if (x[i] === 0) continue;
    for (let j = 0, k = i * outputs; j < outputs; j++, k++) y[j] += x[i] * weights[k];
  }
  return activation === 'linear' ? y : y.map(ACTIVATIONS[activation]);
}

/** Square filters over a picture of [size, size, 3] bytes, moved by their own width, then a ReLU. */
function convolve(picture, { size, width, filters, bias }) {
  const across = Math.floor(size / width);
  const cell = width * width * 3;
  const out = [];
  for (let f = 0; f < bias.length; f++)
    for (let row = 0; row < across; row++)
      for (let col = 0; col < across; col++) {
        let sum = bias[f];
        for (let y = 0; y < width; y++) {
          const start = ((row * width + y) * size + col * width) * 3;
          for (let k = 0; k < width * 3; k++)
            sum += (picture[start + k] / 255) * filters[f * cell + y * width * 3 + k];
        }
        out.push(Math.max(0, sum));
      }
  return out;
}
