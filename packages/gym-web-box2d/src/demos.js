// Demo controllers. The first two are Gymnasium's own heuristics (Farama Foundation, MIT License).
export const DEMOS = {
  LunarLander: function policy(s, t, env) {
    // Aim for the pad, then slow down.
    const aim = Math.max(-0.4, Math.min(0.4, s[0] * 0.5 + s[2]));
    const hover = 0.55 * Math.abs(s[0]);
    let turn = (aim - s[4]) * 0.5 - s[5];
    let lift = (hover - s[1]) * 0.5 - s[3] * 0.5;
    if (s[6] || s[7]) {
      turn = 0;
      lift = -s[3] * 0.5;
    }
    if (!env.action_space.n) return [lift * 20 - 1, -turn * 20];
    if (lift > Math.abs(turn) && lift > 0.05) return 2;
    return turn < -0.05 ? 3 : turn > 0.05 ? 1 : 0;
  },
  BipedalWalker: function policy(s, t) {
    // Walk with three states: stand on one leg, put the other down, push off.
    const m =
      t === 0 || !policy.memory
        ? (policy.memory = { state: 1, moving: 0, knee: 0.1 })
        : policy.memory;
    if (t === 0) return [0, 0, 0, 0]; // Gymnasium's loop also starts with an empty action
    const speed = 0.29;
    const stand = 1 - m.moving;
    const a = 4 + 5 * m.moving;
    const b = 4 + 5 * stand;
    const hip = [null, null];
    const knee = [null, null];
    if (m.state === 1) {
      hip[m.moving] = 1.1;
      knee[m.moving] = -0.6;
      m.knee = Math.min(m.knee + (s[2] > speed ? 0.06 : 0.03), 0.1);
      knee[stand] = m.knee;
      if (s[b] < 0.1) m.state = 2;
    }
    if (m.state === 2) {
      hip[m.moving] = 0.1;
      knee[m.moving] = 0.1;
      knee[stand] = m.knee;
      if (s[a + 4]) {
        m.state = 3;
        m.knee = Math.min(s[a + 2], 0.1);
      }
    }
    if (m.state === 3) {
      knee[m.moving] = m.knee;
      knee[stand] = 1;
      if (s[b + 2] > 0.88 || s[2] > 1.2 * speed) {
        m.state = 1;
        m.moving = 1 - m.moving;
      }
    }
    const out = [];
    for (const i of [0, 1]) {
      const h = 4 + 5 * i;
      const H = (hip[i] ? 0.9 * (hip[i] - s[h]) - 0.25 * s[h + 1] : 0) + 0.9 * s[0] + 1.5 * s[1];
      const K = (knee[i] ? 4 * (knee[i] - s[h + 2]) - 0.25 * s[h + 3] : 0) - 15 * s[3];
      out.push(0.5 * H, 0.5 * K);
    }
    return out;
  },
  CarRacing: function policy(obs, t, env) {
    // Drive by the map instead of the picture: steer at a point ahead on the track, and slow down for bends.
    const { car, track } = env.unwrapped;
    const h = car.hull.state;
    const n = track.length;
    const near = track.reduce(
      (best, p, i) => {
        const d = (p[2] - h.x) ** 2 + (p[3] - h.y) ** 2;
        return d < best[0] ? [d, i] : best;
      },
      [Infinity, 0],
    )[1];
    const error = (ahead) => {
      const p = track[(near + ahead) % n];
      const a = Math.atan2(p[3] - h.y, p[2] - h.x) - (h.angle + Math.PI / 2);
      return Math.atan2(Math.sin(a), Math.cos(a));
    };
    const speed = Math.hypot(h.vx, h.vy);
    const steer = -2 * error(5) + 0.15 * h.w;
    const bend = Math.abs(error(14));
    const want = Math.max(25, 60 - 45 * bend);
    if (env.action_space.n)
      return Math.abs(steer) > 0.25
        ? steer > 0
          ? 1
          : 2
        : speed < want * 0.8
          ? 3
          : speed > want * 1.2
            ? 4
            : 0;
    return [steer, speed < want ? 0.5 : 0, speed > want + 8 ? 0.3 : 0];
  },
};
