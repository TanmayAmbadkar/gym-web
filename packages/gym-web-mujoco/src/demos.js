// Built-in demo controllers. Each is a complete function, so the code widget can show its text.
export const DEMOS = {
  HalfCheetah: function policy(obs, t, env) {
    // A running gait: each motor follows a sine wave.
    const size = [-1.9, 2.82, -0.09, 0.57, -0.11, -0.57];
    const phase = [-0.55, -1.75, 1.39, -1.19, 2.92, 0.57];
    const time = t * env.unwrapped.dt;
    return size.map((s, i) => s * Math.sin(16.16 * time + phase[i]));
  },
  Swimmer: function policy(obs, t, env) {
    // A travelling wave along the body.
    const w = 3.35 * t * env.unwrapped.dt;
    return [-2.83 * Math.sin(w), 1.41 * Math.sin(w + 2.61)];
  },
  InvertedPendulum: function policy(obs) {
    // Balance: push the cart towards the lean.
    return [1.11 * obs[0] + 9.69 * obs[1] + obs[2] + 2.33 * obs[3]];
  },
  InvertedDoublePendulum: function policy(obs) {
    // Balance both poles with one linear rule.
    const gain = [-0.07, -0.58, -3.42, 0, 0, -0.55, -1.49, -1.29, 2.27];
    return [gain.reduce((u, g, i) => u + g * obs[i], 0)];
  },
  Reacher: function policy(obs) {
    // Pull the fingertip to the target: Jacobian transposed x gap, minus damping.
    const [c0, c1, s0, s1, , , v0, v1, gx, gy] = obs;
    const dx = -gx;
    const dy = -gy;
    const x2 = 0.11 * (c0 * c1 - s0 * s1);
    const y2 = 0.11 * (s0 * c1 + c0 * s1);
    const x = 0.1 * c0 + x2;
    const y = 0.1 * s0 + y2;
    return [25 * (x * dy - y * dx) - 0.12 * v0, 25 * (x2 * dy - y2 * dx) - 0.12 * v1];
  },
};
export const wave = function policy(obs, t, env) {
  // No tuned demo for this robot: gentle sine waves. Return one number per motor.
  const { low, high } = env.action_space;
  return Array.from(low, (l, i) => ((high[i] - l) / 2) * Math.sin(0.2 * t + i));
};
