// Networks made by hand for the classic control environments.
import { above, abs, build, clip, constant, graph, inputs, min, unless } from '../circuit.js';

/** One neuron: push towards the way the pole is falling. */
export function cartPole() {
  const [x, speed, angle, spin] = inputs(4);
  const lean = x.times(0.1).plus(speed, 0.3).plus(angle, 3).plus(spin);
  return build(4, [constant(0), lean], { output: 'argmax' });
}

/**
 * Push right while the speed lies between two curves over the position, and left otherwise. That rocks the car up
 * the left hill just far enough and turns it round in time. The heights of the curves were tuned by random search.
 */
export function mountainCar() {
  const [x, speed] = inputs(2);
  const curve = (heights) =>
    graph(
      x,
      [-1.2, -0.9, -0.65, -0.5, -0.3, -0.05, 0.5].map((at, i) => [at, heights[i]]),
    );
  const low = curve([-0.0902, -0.0053, 0.0019, -0.0066, 0.0416, -0.0071, -0.0241]);
  const high = curve([0.0398, 0.0447, 0.0747, 0.0969, 0.0694, 0.0785, 0.0383]);
  const inside = min(speed.minus(low), high.minus(speed));
  return build(2, [constant(0), constant(-1), inside.times(100)], { output: 'argmax' });
}

/** One neuron: push the way the car is moving. */
export function mountainCarContinuous() {
  const [, speed] = inputs(2);
  return build(2, [speed.plus(-1e-4).times(1000)], { output: { low: [-1], high: [1] } });
}

/** Swing until there is just enough energy to reach the top, then hold the pole there. */
export function pendulum() {
  const [up, side, spin] = inputs(3); // cos, sin, angular velocity
  const squares = Array.from({ length: 9 }, (_, i) => [i, i * i]);
  const missing = constant(5)
    .minus(up.times(5))
    .minus(graph(abs(spin), squares).times(1 / 6));
  const pump = clip(missing.times(4), -2, 2); // more energy, or less
  const right = above(spin, 0, 0.02);
  // pump when turning right, minus pump when turning left
  const swing = unless(pump, constant(1).minus(right), 10).minus(unless(pump, right, 10));
  const hold = side.times(-12).minus(spin.times(3));
  const near = above(up, 0.85, 0.02);
  return build(3, [unless(swing, near, 10).plus(unless(hold, constant(1).minus(near), 100))], {
    output: { low: [-2], high: [2] },
  });
}

/** One neuron: always turn the lower link against the swing of the upper one. */
export function acrobot() {
  const spin = inputs(6)[4];
  return build(6, [spin, constant(0), spin.times(-1)], { output: 'argmax' });
}
