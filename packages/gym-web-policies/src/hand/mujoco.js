// Networks written by hand for the MuJoCo robots. No training: the numbers come from how each robot is built.
import { build, clip, constant, graph, inputs } from '../circuit.js';

const limits = (n, high) => ({ low: Array(n).fill(-high), high: Array(n).fill(high) });
const weighted = (x, weights) =>
  Object.entries(weights).reduce((sum, [i, w]) => sum.plus(x[i], w), constant(0));

/* ---------- Pendulums: one neuron each ---------- */

/** Push the cart towards the lean. */
export const invertedPendulum = () =>
  build(4, [weighted(inputs(4), [1.11, 9.69, 1, 2.33])], { output: limits(1, 3) });

/** Hold both poles up. */
export const invertedDoublePendulum = () =>
  build(9, [weighted(inputs(9), [-0.07, -0.58, -3.42, 0, 0, -0.55, -1.49, -1.29, 2.27])], {
    input: { pick: [0, 1, 2, 3, 4, 5, 6, 7, 8] },
    output: limits(1, 1),
  });

/* ---------- Gaits: two units turn around each other like a clock, and the motors read them ---------- */

/** The next position of a clock hand [cos, sin] that turns by `angle` each step */
const turn = ([c, s], angle) => [
  c.times(Math.cos(angle)).plus(s, -Math.sin(angle)),
  c.times(Math.sin(angle)).plus(s, Math.cos(angle)),
];
/** size * sin(clock + phase) */
const wave = ([c, s], size, phase) =>
  s.times(size * Math.cos(phase)).plus(c, size * Math.sin(phase));

/** Each motor follows its own wave. */
export function halfCheetah() {
  const clock = inputs(19).slice(17);
  const size = [-1.9, 2.82, -0.09, 0.57, -0.11, -0.57];
  const phase = [-0.55, -1.75, 1.39, -1.19, 2.92, 0.57];
  const motors = size.map((a, i) => wave(clock, a, phase[i]));
  return build(19, [...motors, ...turn(clock, 16.16 * 0.05)], {
    memory: [1, 0],
    output: limits(6, 1),
  });
}

/** A wave that travels along the body. */
export function swimmer() {
  const clock = inputs(10).slice(8);
  const motors = [wave(clock, -2.83, 0), wave(clock, 1.41, 2.61)];
  return build(10, [...motors, ...turn(clock, 3.35 * 0.04)], {
    memory: [1, 0],
    output: limits(2, 1),
  });
}

/**
 * Trot: opposite legs swing together. A leg sweeps back while its foot is down and forward while it is up. When the
 * body tips, the legs on the low side push down harder.
 */
export function ant() {
  const x = inputs(29);
  const clock = x.slice(27);
  const motors = [];
  // In motor order: where the leg's hip angle is, which way it sweeps, how its ankle bends, and its half of the trot
  for (const [hip, sweep, bend, half, front, left] of [
    [11, -1, 1, Math.PI, 1, -1],
    [5, 1, 1, 0, 1, 1],
    [7, 1, -1, Math.PI, -1, 1],
    [9, -1, -1, 0, -1, -1],
  ]) {
    const hold = (joint, target) =>
      target
        .minus(x[joint])
        .times(2)
        .plus(x[joint + 14], -0.1);
    const tip = x[3].times(0.7 * front).plus(x[2], -0.7 * left);
    const reach = wave(clock, 0.3, half + Math.PI / 2)
      .plus(0.85)
      .plus(tip);
    motors.push(hold(hip, wave(clock, 0.5 * sweep, half)));
    motors.push(hold(hip + 1, reach.times(bend)));
  }
  return build(29, [...motors, ...turn(clock, 0.3)], {
    input: { pick: Array.from({ length: 27 }, (_, i) => i) },
    memory: [1, 0],
    output: limits(8, 1),
  });
}

/* ---------- Balance: springs at the joints, corrected by how far the body leans ---------- */

/** Straight leg; the ankle pushes back against the lean and the hip keeps the body upright. */
function leg(x, thigh, speeds, forward = 0) {
  const [angle, spin] = [x[1], x[speeds - 1]];
  const knee = thigh + 1;
  const ankle = thigh + 2;
  const lean = angle.minus(x[thigh]).minus(x[knee]).plus(-forward);
  const leanSpeed = spin.minus(x[speeds]).minus(x[speeds + 1]);
  return [
    angle.times(-2).plus(spin, -0.2).plus(x[thigh], -1).plus(-forward),
    x[knee].times(-3).plus(x[speeds + 1], -0.1),
    lean.times(-3).plus(leanSpeed, -0.5).plus(x[ankle], -0.5),
  ];
}
/** Stands, leaning on its one foot. */
export const hopper = () => build(11, leg(inputs(11), 2, 8), { output: limits(3, 1) });
/** Stands, leaning a little forward because its feet have no heels. */
export function walker2d() {
  const x = inputs(17);
  return build(
    17,
    [...leg(x, 2, 11, 0.08), ...leg(x, 5, 14, 0.08)].map((m) => m.times(0.2)),
    {
      output: limits(6, 1),
    },
  );
}

// The humanoid's motors: the joint each one turns, and how much it answers to pitch and roll
const HUMANOID = [
  [6, 1.5, 0],
  [5, 0, 0],
  [7, 0, 1],
  [8, 0, 1],
  [9, 0, 0],
  [10, 2, 0],
  [11, 0, 0],
  [12, 0, -1],
  [13, 0, 0],
  [14, 2, 0],
  [15, 0, 0],
  [16, 0, 0],
  [17, 0, 0],
  [18, 0, 0],
  [19, 0, 0],
  [20, 0, 0],
  [21, 0, 0],
];
const body = Array.from({ length: 45 }, (_, i) => i);

/** Springs that hold the standing pose. It has no ankles to balance with, so it topples after a while. */
export function humanoid() {
  const x = inputs(45);
  const motors = HUMANOID.map(([joint, pitch, roll]) =>
    x[joint]
      .times(-1)
      .plus(x[joint + 23], -0.05)
      .plus(x[3], pitch)
      .plus(x[26], 0.1 * pitch)
      .plus(x[2], roll)
      .plus(x[25], 0.1 * roll),
  );
  return build(45, motors, { input: { pick: body }, output: limits(17, 0.4) });
}

/** Sit up: fold at the waist and hips, and push down with the arms. */
export function humanoidStandup() {
  const x = inputs(45);
  const target = { 6: -1, 10: -1.4, 14: -1.4, 11: -1.5, 15: -1.5, 16: -1, 19: 1 };
  const motors = HUMANOID.map(([joint]) =>
    constant(target[joint] ?? 0)
      .minus(x[joint])
      .plus(x[joint + 23], -0.05),
  );
  return build(45, motors, { input: { pick: body }, output: limits(17, 0.4) });
}

/* ---------- Arms ---------- */

/** a * b for |a|, |b| up to `size`, as a quarter of (a + b)² - (a - b)², with each square drawn in straight lines */
function product(a, b, size) {
  const points = Array.from({ length: 41 }, (_, i) => (i / 20 - 1) * 2 * size).map((v) => [
    v,
    v * v,
  ]);
  return graph(a.plus(b), points)
    .minus(graph(a.minus(b), points))
    .times(0.25);
}

/** Pull the fingertip towards the target: each joint turns by force times lever arm, minus some damping. */
export function reacher() {
  const x = inputs(10);
  const pull = [x[8].times(-1), x[9].times(-1)];
  const tip = [x[4].plus(x[8]), x[5].plus(x[9])];
  const elbow = [x[0].times(0.1), x[2].times(0.1)];
  const torque = (arm) => product(arm[0], pull[1], 0.3).minus(product(arm[1], pull[0], 0.3));
  const forearm = [tip[0].minus(elbow[0]), tip[1].minus(elbow[1])];
  return build(
    10,
    [torque(tip).times(25).plus(x[6], -0.12), torque(forearm).times(25).plus(x[7], -0.12)],
    { input: { pick: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] }, output: limits(2, 1) },
  );
}

/** Reach for the near side of the object and lean on it towards the goal. */
export function pusher() {
  const x = inputs(23);
  const [tip, object, goal] = [14, 17, 20].map((i) => [x[i], x[i + 1], x[i + 2]]);
  const force = [0, 1, 2].map((k) =>
    object[k]
      .minus(tip[k])
      .times(2)
      .plus(goal[k].minus(object[k]).times(k < 2 ? 1 : 0)),
  );
  const damp = (signal, i) => signal.plus(x[7 + i], -0.6);
  const motors = [
    force[1].times(2).minus(force[0].times(2)),
    force[2].times(-3),
    x[2].times(-1),
    force[1].plus(force[0]).times(2),
    x[4].times(-1),
    x[5].times(-1),
    x[6].times(-1),
  ].map((m, i) => clip(damp(m, i), -2, 2));
  return build(23, motors, { output: limits(7, 2) });
}
