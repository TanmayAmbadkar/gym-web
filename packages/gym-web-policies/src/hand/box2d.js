// Networks made by hand for LunarLander: Gymnasium's own landing rule, rewritten as layers of weights.
import { above, abs, build, clip, constant, inputs, min, relu, unless } from '../circuit.js';

/** Aim for the pad, then slow down. Returns the wanted turn and lift. */
function landing() {
  const [x, y, vx, vy, angle, spin, left, right] = inputs(8);
  const lean = clip(x.times(0.5).plus(vx), -0.4, 0.4);
  const landed = clip(left.plus(right), 0, 1);
  const turn = lean.minus(angle).times(0.5).minus(spin);
  const climb = abs(x).times(0.55).minus(y).times(0.5);
  return {
    turn: unless(turn, landed, 20),
    lift: unless(climb, landed, 20).minus(vy.times(0.5)),
  };
}

export function lunarLander() {
  const { turn, lift } = landing();
  return build(8, [constant(0.05), turn, lift, turn.times(-1)], { output: 'argmax' });
}

export function lunarLanderContinuous() {
  const { turn, lift } = landing();
  return build(8, [lift.times(20).plus(-1), turn.times(-20)], {
    output: { low: [-1, -1], high: [1, 1] },
  });
}

/** a where the switch is on (1), b where it is off (0) */
const choose = (on, a, b, limit = 20) =>
  unless(a, constant(1).minus(on), limit).plus(unless(b, on, limit));
const and = (a, b) => relu(a.plus(b).plus(-1));
const or = (a, b) => constant(1).minus(relu(constant(1).minus(a).minus(b)));
const not = (a) => constant(1).minus(a);

/**
 * Gymnasium's walking rule as a network with memory: stand on one leg, put the other down, push off, change legs.
 * It remembers which of the three it is doing, which leg is moving, and the bend of the standing knee.
 */
export function bipedalWalker() {
  const x = inputs(29);
  const [standing, reaching, pushing, second] = x.slice(24, 28).map((s) => above(s, 0.45, 0.1));
  const bend = x[28];
  // Five numbers per leg: hip angle and speed, knee angle and speed, on the ground
  const legs = [x.slice(4, 9), x.slice(9, 14)];
  const moving = legs[0].map((_, i) => choose(second, legs[1][i], legs[0][i]));
  const other = legs[0].map((_, i) => choose(second, legs[0][i], legs[1][i]));
  const fast = (limit) => above(x[2], limit, 1e-3);

  const straighter = min(bend.plus(fast(0.29).times(0.03)).plus(0.03), constant(0.1));
  const held = choose(standing, straighter, bend);
  const lower = and(standing, not(above(other[0], 0.1, 1e-3))); // the standing leg is behind
  const down = or(reaching, lower);
  const landed = and(down, moving[4]);
  const knee = choose(landed, min(moving[2], constant(0.1)), held);
  const push = or(pushing, landed);
  const change = and(push, or(above(other[2], 0.88, 1e-3), fast(0.348)));

  const hipTarget = choose(down, constant(0.1), constant(1.1));
  const kneeTarget = choose(push, knee, choose(down, constant(0.1), constant(-0.6)));
  const hip = unless(hipTarget.minus(moving[0]).times(0.9).minus(moving[1].times(0.25)), pushing);
  const spring = (target, leg) => target.minus(leg[2]).times(4).minus(leg[3].times(0.25));
  const upright = x[0].times(0.9).plus(x[1], 1.5);
  const motors = [
    hip,
    spring(kneeTarget, moving),
    constant(0),
    spring(choose(push, constant(1), held), other),
  ];
  const order = [0, 1, 2, 3].map((i) => choose(second, motors[(i + 2) % 4], motors[i], 60));
  const actions = order.map((m, i) => m.plus(i % 2 ? x[3].times(-15) : upright).times(0.5));
  const memory = [
    standing.minus(lower).plus(change),
    down.minus(landed),
    push.minus(change),
    choose(change, not(second), second),
    knee,
  ];
  return build(29, [...actions, ...memory], {
    memory: [1, 0, 0, 0, 0.1],
    output: { low: Array(4).fill(-1), high: Array(4).fill(1) },
  });
}

/**
 * Drives from the picture. Two filters look at squares of 4 x 4 pixels: one lights up on road, the other on the
 * dashboard's speed bar. The driver steers towards the middle of the road ahead and holds a steady speed.
 */
export function carRacing() {
  const across = 24;
  const filter = (rgb) => Array.from({ length: 16 }, () => rgb.map((c) => c / 16)).flat();
  const conv = {
    size: 96,
    width: 4,
    filters: Float32Array.from([...filter([2.5, -2.5, 0]), ...filter([0, 0, 2])]),
    bias: Float32Array.from([1, 0]),
  };
  const x = inputs(2 * across * across);
  const road = (row, col) => x[row * across + col];
  const speedBar = [21, 22, 23].reduce(
    (sum, row) => sum.plus(x[(across + row) * across + 3]),
    constant(0),
  );
  const speed = speedBar.times(1 / 0.0115);
  const offset = (row) => {
    let sum = constant(0);
    for (let col = 0; col < across; col++) sum = sum.plus(road(row, col), (col - 11.5) / 5);
    return clip(sum, -8, 8); // how many squares the road is to the right
  };
  const steer = [9, 10, 11, 12, 13, 14].reduce(
    (sum, row) => sum.plus(offset(row), 0.08),
    constant(0),
  );
  const bend = abs(offset(8).minus(offset(12)));
  const wanted = clip(constant(90).minus(bend.times(12)), 30, 90);
  const push = wanted.minus(speed).times(0.05);
  return build(2 * across * across, [steer, push, push.times(-1).plus(-0.3)], {
    conv,
    output: { low: [-1, 0, 0], high: [1, 0.6, 0.6] },
  });
}
