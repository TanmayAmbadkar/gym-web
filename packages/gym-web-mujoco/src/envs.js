// Gymnasium's MuJoCo environments, ported line for line from Gymnasium 1.4.0 (Farama Foundation, MIT License).
// Physics is Google DeepMind's MuJoCo 4.2.0 compiled to WebAssembly (Apache-2.0).
import { ASSETS } from './assets.js';

let mj = null;
export const setEngine = (m) => {
  mj = m;
};

/** core is gym-web's toolkit, passed in so this file needs no import from it. */
export function defineEnvs({
  Box,
  np_random,
  numpy: { pairwise, sumsq, scaled, clip, clipAll, norm, sub, concat },
}) {
  /* ---------- MujocoEnv ---------- */

  class MujocoEnv {
    constructor(xml_file, frame_skip, o, v4fps) {
      if (!mj) throw new Error('Call await init(id) before make(id).');
      const xml = xml_file.trimStart().startsWith('<') ? xml_file : ASSETS[xml_file];
      if (!xml) throw new Error(`File ${xml_file} does not exist`);
      this.mj = mj;
      this.xml = xml;
      this.model = mj.MjModel.from_xml_string(xml);
      if (!this.model) throw new Error('MuJoCo could not load this model');
      this.data = new mj.MjData(this.model);
      this.init_qpos = this.data.qpos.slice();
      this.init_qvel = this.data.qvel.slice();
      this.frame_skip = frame_skip;
      this._timestep = this.model.opt.timestep;
      this.dt = this._timestep * frame_skip;
      const fps = Math.round(1 / this.dt);
      if (v4fps && fps !== v4fps) throw new Error(`Expected value: ${fps}, Actual value: ${v4fps}`);
      this.metadata = { render_modes: ['human', 'rgb_array'], render_fps: fps }; // drawn by renderer.js
      const r = this.model.actuator_ctrlrange;
      const nu = this.model.nu;
      const at = (k) => Array.from({ length: nu }, (_, i) => r[2 * i + k]);
      this.action_space = new Box(at(0), at(1), [nu], 'float32');
      this.default_camera_config = o.default_camera_config ?? null;
      this._o = o;
      this._rng = null;
      this.np_random_seed = null;
      this._bodies = {};
    }
    _obsSpace() {
      this.observation_space = new Box(-Infinity, Infinity, [this._get_obs().length], 'float64');
    }
    get np_random() {
      if (!this._rng) [this._rng, this.np_random_seed] = np_random();
      return this._rng;
    }
    get unwrapped() {
      return this;
    }
    body_id(b) {
      return typeof b === 'number' ? b : (this._bodies[b] ??= mj.mj_name2id(this.model, 1, b));
    }
    get_body_com(b) {
      const i = 3 * this.body_id(b);
      return this.data.xpos.slice(i, i + 3);
    }
    state_vector() {
      return concat([this.data.qpos, this.data.qvel]);
    }
    set_state(qpos, qvel) {
      if (qpos.length !== this.model.nq || qvel.length !== this.model.nv)
        throw new Error('set_state: wrong shape');
      this.data.qpos.set(qpos);
      this.data.qvel.set(qvel);
      mj.mj_forward(this.model, this.data);
    }
    do_simulation(ctrl, n) {
      if (ctrl.length !== this.model.nu)
        throw new Error(
          `Action dimension mismatch. Expected (${this.model.nu},), found (${ctrl.length},)`,
        );
      this.data.ctrl.set(ctrl);
      for (let i = 0; i < n; i++) mj.mj_step(this.model, this.data);
      mj.mj_rnePostConstraint(this.model, this.data);
    }
    reset({ seed = null } = {}) {
      if (seed != null) [this._rng, this.np_random_seed] = np_random(seed);
      mj.mj_resetData(this.model, this.data);
      const obs = this.reset_model();
      return [obs, this._get_reset_info()];
    }
    _get_reset_info() {
      return {};
    }
    /** qpos = init + U(-s, s), qvel = init + (U(-s, s) or s * N(0, 1)) */
    _noise(s, normal) {
      const u = this.np_random.uniform(-s, s, this.model.nq);
      const v = normal
        ? this.np_random.standard_normal(this.model.nv).map((x) => s * x)
        : this.np_random.uniform(-s, s, this.model.nv);
      return [u.map((x, i) => this.init_qpos[i] + x), v.map((x, i) => this.init_qvel[i] + x)];
    }
    close() {
      if (this.data) {
        this.data.delete();
        this.model.delete();
        this.data = this.model = null;
      }
    }
  }

  const track = (trackbodyid, distance, z) => ({
    trackbodyid,
    distance,
    lookat: [0, 0, z],
    elevation: -20,
  });

  /* ---------- Ant ---------- */

  class Ant extends MujocoEnv {
    constructor(v4, k) {
      const o = {
        xml_file: 'ant.xml',
        frame_skip: 5,
        default_camera_config: { distance: 4 },
        forward_reward_weight: 1,
        ctrl_cost_weight: 0.5,
        contact_cost_weight: 5e-4,
        healthy_reward: 1,
        main_body: v4 ? 'torso' : 1,
        terminate_when_unhealthy: true,
        healthy_z_range: [0.2, 1],
        contact_force_range: [-1, 1],
        reset_noise_scale: 0.1,
        exclude_current_positions_from_observation: true,
        ...(v4 ? { use_contact_forces: false } : { include_cfrc_ext_in_observation: true }),
        ...k,
      };
      super(o.xml_file, o.frame_skip, o, v4 && 20);
      this.v4 = v4;
      this._obsSpace();
    }
    get contact_forces() {
      return clipAll(this.data.cfrc_ext.slice(), ...this._o.contact_force_range);
    }
    get is_healthy() {
      const [lo, hi] = this._o.healthy_z_range;
      const z = this.data.qpos[2];
      return this.state_vector().every(Number.isFinite) && lo <= z && z <= hi;
    }
    step(action) {
      const o = this._o;
      const b = this.get_body_com(o.main_body);
      this.do_simulation(action, this.frame_skip);
      const a = this.get_body_com(o.main_body);
      const vx = (a[0] - b[0]) / this.dt;
      const vy = (a[1] - b[1]) / this.dt;
      const healthy = this.is_healthy;
      const ctrl = scaled(o.ctrl_cost_weight, sumsq(action), action);
      const terminated = !healthy && o.terminate_when_unhealthy;
      const obs = this._get_obs();
      if (this.v4) {
        const survive = (healthy || o.terminate_when_unhealthy) * o.healthy_reward;
        const info = {
          reward_forward: vx,
          reward_ctrl: -ctrl,
          reward_survive: survive,
          x_position: a[0],
          y_position: a[1],
          distance_from_origin: norm(a.subarray(0, 2)),
          x_velocity: vx,
          y_velocity: vy,
          forward_reward: vx,
        };
        let costs = ctrl;
        if (o.use_contact_forces) {
          const c = o.contact_cost_weight * sumsq(this.contact_forces);
          costs += c;
          info.reward_ctrl = -c;
        }
        return [obs, vx + survive - costs, terminated, false, info];
      }
      const forward = vx * o.forward_reward_weight;
      const survive = healthy * o.healthy_reward;
      const contact = o.contact_cost_weight * sumsq(this.contact_forces);
      return [
        obs,
        forward + survive - (ctrl + contact),
        terminated,
        false,
        {
          ...this._get_reset_info(),
          x_velocity: vx,
          y_velocity: vy,
          reward_forward: forward,
          reward_ctrl: -ctrl,
          reward_contact: -contact,
          reward_survive: survive,
        },
      ];
    }
    _get_obs() {
      const o = this._o;
      const parts = [
        this.data.qpos.subarray(o.exclude_current_positions_from_observation ? 2 : 0),
        this.data.qvel,
      ];
      if (this.v4 ? o.use_contact_forces : o.include_cfrc_ext_in_observation)
        parts.push(this.contact_forces.subarray(this.v4 ? 0 : 6));
      return concat(parts);
    }
    reset_model() {
      this.set_state(...this._noise(this._o.reset_noise_scale, true));
      return this._get_obs();
    }
    _get_reset_info() {
      if (this.v4) return {};
      const q = this.data.qpos;
      return { x_position: q[0], y_position: q[1], distance_from_origin: norm(q.subarray(0, 2)) };
    }
  }

  /* ---------- HalfCheetah ---------- */

  class HalfCheetah extends MujocoEnv {
    constructor(v4, k) {
      const o = {
        xml_file: 'half_cheetah.xml',
        frame_skip: 5,
        default_camera_config: { distance: 4 },
        forward_reward_weight: 1,
        ctrl_cost_weight: 0.1,
        reset_noise_scale: 0.1,
        exclude_current_positions_from_observation: true,
        ...k,
      };
      super(o.xml_file, o.frame_skip, o, v4 && 20);
      this.v4 = v4;
      this._obsSpace();
    }
    step(action) {
      const o = this._o;
      const x0 = this.data.qpos[0];
      this.do_simulation(action, this.frame_skip);
      const x = this.data.qpos[0];
      const vx = (x - x0) / this.dt;
      const forward = o.forward_reward_weight * vx;
      const ctrl = scaled(o.ctrl_cost_weight, sumsq(action), action);
      return [
        this._get_obs(),
        forward - ctrl,
        false,
        false,
        {
          x_position: x,
          x_velocity: vx,
          [this.v4 ? 'reward_run' : 'reward_forward']: forward,
          reward_ctrl: -ctrl,
        },
      ];
    }
    _get_obs() {
      return concat([
        this.data.qpos.subarray(this._o.exclude_current_positions_from_observation ? 1 : 0),
        this.data.qvel,
      ]);
    }
    reset_model() {
      this.set_state(...this._noise(this._o.reset_noise_scale, true));
      return this._get_obs();
    }
    _get_reset_info() {
      return this.v4 ? {} : { x_position: this.data.qpos[0] };
    }
  }

  /* ---------- Hopper and Walker2d ---------- */

  class Planar extends MujocoEnv {
    constructor(v4, k, defaults) {
      const o = {
        frame_skip: 4,
        forward_reward_weight: 1,
        ctrl_cost_weight: 1e-3,
        healthy_reward: 1,
        terminate_when_unhealthy: true,
        reset_noise_scale: 5e-3,
        exclude_current_positions_from_observation: true,
        ...defaults,
        ...k,
      };
      super(o.xml_file, o.frame_skip, o, v4 && 125);
      this.v4 = v4;
      this._obsSpace();
    }
    get is_healthy() {
      const o = this._o;
      const z = this.data.qpos[1];
      const a = this.data.qpos[2];
      const [z0, z1] = o.healthy_z_range;
      const [a0, a1] = o.healthy_angle_range;
      const s = o.healthy_state_range;
      return (
        (!s ||
          this.state_vector()
            .subarray(2)
            .every((x) => s[0] < x && x < s[1])) &&
        z0 < z &&
        z < z1 &&
        a0 < a &&
        a < a1
      );
    }
    step(action) {
      const o = this._o;
      const x0 = this.data.qpos[0];
      this.do_simulation(action, this.frame_skip);
      const x = this.data.qpos[0];
      const vx = (x - x0) / this.dt;
      const forward = o.forward_reward_weight * vx;
      const healthy = this.is_healthy;
      const ctrl = scaled(o.ctrl_cost_weight, sumsq(action), action);
      const survive =
        (this.v4 ? healthy || o.terminate_when_unhealthy : healthy) * o.healthy_reward;
      const info = this.v4
        ? { x_position: x, x_velocity: vx }
        : {
            ...this._get_reset_info(),
            x_velocity: vx,
            reward_forward: forward,
            reward_ctrl: -ctrl,
            reward_survive: survive,
          };
      return [
        this._get_obs(),
        forward + survive - ctrl,
        !healthy && o.terminate_when_unhealthy,
        false,
        info,
      ];
    }
    _get_obs() {
      return concat([
        this.data.qpos.subarray(this._o.exclude_current_positions_from_observation ? 1 : 0),
        clipAll(this.data.qvel.slice(), -10, 10),
      ]);
    }
    reset_model() {
      this.set_state(...this._noise(this._o.reset_noise_scale, false));
      return this._get_obs();
    }
    _get_reset_info() {
      return this.v4
        ? {}
        : {
            x_position: this.data.qpos[0],
            z_distance_from_origin: this.data.qpos[1] - this.init_qpos[1],
          };
    }
  }
  class Hopper extends Planar {
    constructor(v4, k) {
      super(v4, k, {
        xml_file: 'hopper.xml',
        default_camera_config: track(2, 3, 1.15),
        healthy_state_range: [-100, 100],
        healthy_z_range: [0.7, Infinity],
        healthy_angle_range: [-0.2, 0.2],
      });
    }
  }
  class Walker2d extends Planar {
    constructor(v4, k) {
      super(v4, k, {
        xml_file: v4 ? 'walker2d.xml' : 'walker2d_v5.xml',
        default_camera_config: track(2, 4, 1.15),
        healthy_z_range: [0.8, 2],
        healthy_angle_range: [-1, 1],
      });
    }
  }

  /* ---------- Humanoid and HumanoidStandup ---------- */

  const INCLUDE = {
    include_cinert_in_observation: true,
    include_cvel_in_observation: true,
    include_qfrc_actuator_in_observation: true,
    include_cfrc_ext_in_observation: true,
  };

  class HumanoidBase extends MujocoEnv {
    _get_obs() {
      const o = this._o;
      const d = this.data;
      const v4 = this.v4;
      const s = v4 ? 0 : 1;
      const on = (k) => v4 || o[k] === true;
      const parts = [d.qpos.subarray(o.exclude_current_positions_from_observation ? 2 : 0), d.qvel];
      if (on('include_cinert_in_observation')) parts.push(d.cinert.subarray(10 * s));
      if (on('include_cvel_in_observation')) parts.push(d.cvel.subarray(6 * s));
      if (on('include_qfrc_actuator_in_observation')) parts.push(d.qfrc_actuator.subarray(6 * s));
      if (on('include_cfrc_ext_in_observation')) parts.push(d.cfrc_ext.subarray(6 * s));
      return concat(parts);
    }
    _tendon() {
      return {
        tendon_length: this.data.ten_length.slice(),
        tendon_velocity: this.data.ten_velocity.slice(),
      };
    }
    reset_model() {
      this.set_state(...this._noise(this._o.reset_noise_scale, false));
      return this._get_obs();
    }
  }

  class Humanoid extends HumanoidBase {
    constructor(v4, k) {
      const o = {
        xml_file: 'humanoid.xml',
        frame_skip: 5,
        default_camera_config: track(1, 4, 2),
        forward_reward_weight: 1.25,
        ctrl_cost_weight: 0.1,
        contact_cost_weight: 5e-7,
        contact_cost_range: [-Infinity, 10],
        healthy_reward: 5,
        terminate_when_unhealthy: true,
        healthy_z_range: [1, 2],
        reset_noise_scale: 0.01,
        exclude_current_positions_from_observation: true,
        ...(v4 ? {} : INCLUDE),
        ...k,
      };
      super(o.xml_file, o.frame_skip, o, v4 && 67);
      this.v4 = v4;
      this._mass = pairwise(this.model.body_mass);
      this._obsSpace();
    }
    _mass_center() {
      const m = this.model.body_mass;
      const x = this.data.xipos;
      let a = 0;
      let b = 0;
      for (let i = 0; i < m.length; i++) {
        a += m[i] * x[3 * i];
        b += m[i] * x[3 * i + 1];
      }
      return [a / this._mass, b / this._mass];
    }
    step(action) {
      const o = this._o;
      const b = this._mass_center();
      this.do_simulation(action, this.frame_skip);
      const a = this._mass_center();
      const vx = (a[0] - b[0]) / this.dt;
      const vy = (a[1] - b[1]) / this.dt;
      const z = this.data.qpos[2];
      const ctrl = o.ctrl_cost_weight * sumsq(this.data.ctrl);
      const forward = o.forward_reward_weight * vx;
      const healthy = o.healthy_z_range[0] < z && z < o.healthy_z_range[1];
      const terminated = !healthy && o.terminate_when_unhealthy;
      const survive =
        (this.v4 ? healthy || o.terminate_when_unhealthy : healthy) * o.healthy_reward;
      if (this.v4)
        return [
          this._get_obs(),
          forward + survive - ctrl,
          terminated,
          false,
          {
            reward_linvel: forward,
            reward_quadctrl: -ctrl,
            reward_alive: survive,
            x_position: a[0],
            y_position: a[1],
            distance_from_origin: norm(a),
            x_velocity: vx,
            y_velocity: vy,
            forward_reward: forward,
          },
        ];
      const contact = clip(
        o.contact_cost_weight * sumsq(this.data.cfrc_ext),
        ...o.contact_cost_range,
      );
      return [
        this._get_obs(),
        forward + survive - (ctrl + contact),
        terminated,
        false,
        {
          ...this._get_reset_info(),
          x_velocity: vx,
          y_velocity: vy,
          reward_survive: survive,
          reward_forward: forward,
          reward_ctrl: -ctrl,
          reward_contact: -contact,
        },
      ];
    }
    _get_reset_info() {
      if (this.v4) return {};
      const q = this.data.qpos;
      return {
        x_position: q[0],
        y_position: q[1],
        ...this._tendon(),
        distance_from_origin: norm(q.subarray(0, 2)),
      };
    }
  }

  class HumanoidStandup extends HumanoidBase {
    constructor(v4, k) {
      const o = {
        xml_file: 'humanoidstandup.xml',
        frame_skip: 5,
        default_camera_config: track(1, 4, 0.8925),
        uph_cost_weight: 1,
        ctrl_cost_weight: 0.1,
        impact_cost_weight: 5e-7,
        impact_cost_range: [-Infinity, 10],
        reset_noise_scale: 0.01,
        exclude_current_positions_from_observation: true,
        ...(v4 ? {} : INCLUDE),
        ...k,
      };
      super(o.xml_file, o.frame_skip, o, v4 && 67);
      this.v4 = v4;
      this._obsSpace();
    }
    step(action) {
      const o = this._o;
      this.do_simulation(action, this.frame_skip);
      // uph_cost_weight is accepted but unused, as in Gymnasium
      const up = this.data.qpos[2] / this._timestep;
      const ctrl = o.ctrl_cost_weight * sumsq(this.data.ctrl);
      const impact = clip(o.impact_cost_weight * sumsq(this.data.cfrc_ext), ...o.impact_cost_range);
      return [
        this._get_obs(),
        up - ctrl - impact + 1,
        false,
        false,
        {
          ...this._get_reset_info(),
          reward_linup: up,
          reward_quadctrl: -ctrl,
          reward_impact: -impact,
        },
      ];
    }
    _get_reset_info() {
      if (this.v4) return {};
      const q = this.data.qpos;
      return {
        x_position: q[0],
        y_position: q[1],
        z_distance_from_origin: q[2] - this.init_qpos[2],
        ...this._tendon(),
      };
    }
  }

  /* ---------- Pendulums ---------- */

  class InvertedPendulum extends MujocoEnv {
    constructor(v4, k) {
      const o = {
        xml_file: 'inverted_pendulum.xml',
        frame_skip: 2,
        default_camera_config: { trackbodyid: 0, distance: 2.04 },
        reset_noise_scale: 0.01,
        ...k,
      };
      super(o.xml_file, o.frame_skip, o, v4 && 25);
      this.v4 = v4;
      this._obsSpace();
    }
    step(action) {
      this.do_simulation(action, this.frame_skip);
      const obs = this._get_obs();
      const terminated = !obs.every(Number.isFinite) || Math.abs(obs[1]) > 0.2;
      const reward = this.v4 ? 1 : +!terminated;
      return [obs, reward, terminated, false, this.v4 ? {} : { reward_survive: reward }];
    }
    _get_obs() {
      return this.state_vector();
    }
    reset_model() {
      this.set_state(...this._noise(this._o.reset_noise_scale, false));
      return this._get_obs();
    }
  }

  class InvertedDoublePendulum extends MujocoEnv {
    constructor(v4, k) {
      const o = {
        xml_file: 'inverted_double_pendulum.xml',
        frame_skip: 5,
        default_camera_config: v4
          ? { trackbodyid: 0, distance: 4.1225, lookat: [0, 0, 0.1225] }
          : null,
        healthy_reward: 10,
        reset_noise_scale: 0.1,
        ...k,
      };
      super(o.xml_file, o.frame_skip, o, v4 && 20);
      this.v4 = v4;
      this._obsSpace();
    }
    step(action) {
      this.do_simulation(action, this.frame_skip);
      const d = this.data;
      const x = d.site_xpos[0];
      const y = d.site_xpos[2];
      const v1 = d.qvel[1];
      const v2 = d.qvel[2];
      const terminated = y <= 1;
      const dist = 0.01 * (x * x) + (y - 2) * (y - 2);
      const vel = 1e-3 * (v1 * v1) + 5e-3 * (v2 * v2);
      const alive = this.v4 ? 10 : this._o.healthy_reward * !terminated;
      return [
        this._get_obs(),
        alive - dist - vel,
        terminated,
        false,
        this.v4 ? {} : { reward_survive: alive, distance_penalty: -dist, velocity_penalty: -vel },
      ];
    }
    _get_obs() {
      const d = this.data;
      const th = d.qpos.slice(1);
      const f = clipAll(d.qfrc_constraint.slice(), -10, 10);
      return concat([
        d.qpos.subarray(0, 1),
        th.map(Math.sin),
        th.map(Math.cos),
        clipAll(d.qvel.slice(), -10, 10),
        this.v4 ? f : f.subarray(0, 1),
      ]);
    }
    reset_model() {
      this.set_state(...this._noise(this._o.reset_noise_scale, true));
      return this._get_obs();
    }
  }

  /* ---------- Pusher and Reacher ---------- */

  class Pusher extends MujocoEnv {
    constructor(v4, k) {
      const { force, ...rest } = k;
      if (v4 && !force)
        throw new Error(
          '`Pusher-v4` is only supported on `mujoco<3`, for more information https://github.com/Farama-Foundation/Gymnasium/issues/950 (pass { force: true } to run it anyway)',
        );
      const o = {
        xml_file: v4 ? 'pusher.xml' : 'pusher_v5.xml',
        frame_skip: 5,
        default_camera_config: { trackbodyid: -1, distance: 4 },
        reward_near_weight: 0.5,
        reward_dist_weight: 1,
        reward_control_weight: 0.1,
        ...rest,
      };
      super(o.xml_file, o.frame_skip, o, v4 && 20);
      this.v4 = v4;
      this._obsSpace();
    }
    _rew(a) {
      const o = this._o;
      const obj = this.get_body_com('object');
      const near = -norm(sub(obj, this.get_body_com('tips_arm')));
      const dist = -norm(sub(obj, this.get_body_com('goal')));
      const c = -sumsq(a);
      if (this.v4)
        return [dist + scaled(0.1, c, a) + 0.5 * near, { reward_dist: dist, reward_ctrl: c }];
      const n = near * o.reward_near_weight;
      const d = dist * o.reward_dist_weight;
      const ctrl = scaled(o.reward_control_weight, c, a);
      return [d + ctrl + n, { reward_dist: d, reward_ctrl: ctrl, reward_near: n }];
    }
    step(action) {
      let r = this.v4 && this._rew(action); // v4 rewards the state before the step
      this.do_simulation(action, this.frame_skip);
      r ||= this._rew(action);
      return [this._get_obs(), r[0], false, false, r[1]];
    }
    _get_obs() {
      const d = this.data;
      return concat([
        d.qpos.subarray(0, 7),
        d.qvel.subarray(0, 7),
        ...['tips_arm', 'object', 'goal'].map((b) => this.get_body_com(b)),
      ]);
    }
    reset_model() {
      const g = this.np_random;
      const q = this.init_qpos;
      const n = q.length;
      this.goal_pos = [0, 0];
      do this.cylinder_pos = [g.uniform(-0.3, 0, 1)[0], g.uniform(-0.2, 0.2, 1)[0]];
      while (!(norm(this.cylinder_pos) > 0.17));
      q.set([...this.cylinder_pos, ...this.goal_pos], n - 4);
      const v = g.uniform(-0.005, 0.005, this.model.nv).map((x, i) => this.init_qvel[i] + x);
      v.fill(0, v.length - 4);
      this.set_state(q, v);
      return this._get_obs();
    }
  }

  class Reacher extends MujocoEnv {
    constructor(v4, k) {
      const o = {
        xml_file: 'reacher.xml',
        frame_skip: 2,
        default_camera_config: { trackbodyid: 0 },
        reward_dist_weight: 1,
        reward_control_weight: 1,
        ...k,
      };
      super(o.xml_file, o.frame_skip, o, v4 && 50);
      this.v4 = v4;
      this._obsSpace();
    }
    _vec() {
      return sub(this.get_body_com('fingertip'), this.get_body_com('target'));
    }
    _rew(a) {
      const o = this._o;
      const d = -norm(this._vec()) * o.reward_dist_weight;
      const c = scaled(o.reward_control_weight, -sumsq(a), a);
      return [d + c, { reward_dist: d, reward_ctrl: c }];
    }
    step(action) {
      let r = this.v4 && this._rew(action); // v4 rewards the state before the step
      this.do_simulation(action, this.frame_skip);
      r ||= this._rew(action);
      return [this._get_obs(), r[0], false, false, r[1]];
    }
    _get_obs() {
      const d = this.data;
      const th = d.qpos.slice(0, 2);
      const v = this._vec();
      return concat([
        th.map(Math.cos),
        th.map(Math.sin),
        d.qpos.subarray(2),
        d.qvel.subarray(0, 2),
        this.v4 ? v : v.subarray(0, 2),
      ]);
    }
    reset_model() {
      const g = this.np_random;
      const q = g.uniform(-0.1, 0.1, this.model.nq).map((x, i) => x + this.init_qpos[i]);
      do this.goal = g.uniform(-0.2, 0.2, 2);
      while (!(norm(this.goal) < 0.2));
      q.set(this.goal, q.length - 2);
      const v = g.uniform(-0.005, 0.005, this.model.nv).map((x, i) => this.init_qvel[i] + x);
      v.fill(0, v.length - 2);
      this.set_state(q, v);
      return this._get_obs();
    }
  }

  /* ---------- Swimmer ---------- */

  class Swimmer extends MujocoEnv {
    constructor(v4, k) {
      const o = {
        xml_file: 'swimmer.xml',
        frame_skip: 4,
        default_camera_config: null,
        forward_reward_weight: 1,
        ctrl_cost_weight: 1e-4,
        reset_noise_scale: 0.1,
        exclude_current_positions_from_observation: true,
        ...k,
      };
      super(o.xml_file, o.frame_skip, o, v4 && 25);
      this.v4 = v4;
      this._obsSpace();
    }
    step(action) {
      const o = this._o;
      const b = this.data.qpos.slice(0, 2);
      this.do_simulation(action, this.frame_skip);
      const a = this.data.qpos.slice(0, 2);
      const vx = (a[0] - b[0]) / this.dt;
      const vy = (a[1] - b[1]) / this.dt;
      const forward = o.forward_reward_weight * vx;
      const ctrl = scaled(o.ctrl_cost_weight, sumsq(action), action);
      const pos = {
        x_position: a[0],
        y_position: a[1],
        distance_from_origin: norm(a),
        x_velocity: vx,
        y_velocity: vy,
      };
      return [
        this._get_obs(),
        forward - ctrl,
        false,
        false,
        this.v4
          ? { reward_fwd: forward, reward_ctrl: -ctrl, ...pos, forward_reward: forward }
          : { ...pos, reward_forward: forward, reward_ctrl: -ctrl },
      ];
    }
    _get_obs() {
      return concat([
        this.data.qpos.subarray(this._o.exclude_current_positions_from_observation ? 2 : 0),
        this.data.qvel,
      ]);
    }
    reset_model() {
      this.set_state(...this._noise(this._o.reset_noise_scale, false));
      return this._get_obs();
    }
    _get_reset_info() {
      if (this.v4) return {};
      const q = this.data.qpos;
      return { x_position: q[0], y_position: q[1], distance_from_origin: norm(q.subarray(0, 2)) };
    }
  }

  /* ---------- Registry, make() and TimeLimit ---------- */

  const envs = [];
  for (const [name, cls, max_episode_steps, reward_threshold] of [
    ['Ant', Ant, 1000, 6000],
    ['HalfCheetah', HalfCheetah, 1000, 4800],
    ['Hopper', Hopper, 1000, 3800],
    ['Humanoid', Humanoid, 1000, null],
    ['HumanoidStandup', HumanoidStandup, 1000, null],
    ['InvertedDoublePendulum', InvertedDoublePendulum, 1000, 9100],
    ['InvertedPendulum', InvertedPendulum, 1000, 950],
    ['Pusher', Pusher, 100, 0],
    ['Reacher', Reacher, 50, -3.75],
    ['Swimmer', Swimmer, 1000, 360],
    ['Walker2d', Walker2d, 1000, null],
  ])
    for (const v of [4, 5])
      envs.push({
        id: `${name}-v${v}`,
        max_episode_steps,
        reward_threshold,
        entry_point: (k) => new cls(v === 4, k),
      });
  return envs;
}
