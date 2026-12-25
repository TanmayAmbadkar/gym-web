// Names every number in an observation, grouped the way Gymnasium's docs list them.
// mj_id2name returns junk for unnamed parts in the WebAssembly build, so look at the name table first.
const ADR = { 1: 'name_bodyadr', 3: 'name_jntadr', 19: 'name_actuatoradr' };
const nameOf = (mj, m, type, i) => (m.names[m[ADR[type]][i]] ? mj.mj_id2name(m, type, i) : '');

export function observation_groups(env) {
  const u = env.unwrapped;
  const { mj, model: m, _o: o, v4 } = u;
  const name = env.spec.name;
  const nm = (type, i, alt) => (nameOf(mj, m, type, i) || alt).replace(/_/g, ' ');
  const qpos = [];
  const dof = [];
  for (let j = 0; j < m.njnt; j++) {
    const t = m.jnt_type[j];
    const n = nm(3, j, `joint ${j}`);
    if (t === 0) {
      qpos.push(...['x', 'y', 'z', 'quat w', 'quat x', 'quat y', 'quat z'].map((s) => `${n} ${s}`));
      dof.push(...['x', 'y', 'z', 'roll', 'pitch', 'yaw'].map((s) => `${n} ${s}`));
    } else if (t === 1) {
      qpos.push(...['w', 'x', 'y', 'z'].map((s) => `${n} quat ${s}`));
      dof.push(...['x', 'y', 'z'].map((s) => `${n} ${s}`));
    } else {
      qpos.push(n);
      dof.push(n);
    }
  }
  const bodies = (from) =>
    Array.from({ length: m.nbody - from }, (_, i) => nm(1, i + from, `body ${i + from}`));
  const per = (from, parts) => bodies(from).flatMap((b) => parts.map((p) => `${b} ${p}`));
  const V6 = ['ang x', 'ang y', 'ang z', 'lin x', 'lin y', 'lin z'];
  const F6 = ['torque x', 'torque y', 'torque z', 'force x', 'force y', 'force z'];
  const xyz = (b) => ['x', 'y', 'z'].map((s) => `${b} ${s}`);
  if (name === 'InvertedDoublePendulum')
    return [
      ['Cart position', ['cart']],
      ['Pole angles', ['sin hinge', 'sin hinge2', 'cos hinge', 'cos hinge2']],
      ['Velocities', dof],
      ['Constraint force', v4 ? dof : ['cart']],
    ];
  if (name === 'Pusher')
    return [
      ['Joint angles', qpos.slice(0, 7)],
      ['Joint velocities', dof.slice(0, 7)],
      ['Points in space', ['fingertip', 'object', 'goal'].flatMap(xyz)],
    ];
  if (name === 'Reacher')
    return [
      ['Joint angles', ['cos joint0', 'cos joint1', 'sin joint0', 'sin joint1']],
      ['Target', ['target x', 'target y']],
      ['Joint velocities', ['joint0', 'joint1']],
      ['Fingertip minus target', v4 ? ['x', 'y', 'z'] : ['x', 'y']],
    ];
  const planar = ['HalfCheetah', 'Hopper', 'Walker2d'].includes(name);
  const full =
    name === 'InvertedPendulum' || o.exclude_current_positions_from_observation === false;
  const g = [
    ['Positions', qpos.slice(full ? 0 : planar ? 1 : 2)],
    ['Velocities', dof],
  ];
  const s = v4 ? 0 : 1;
  const on = (k) => v4 || o[k] === true;
  if (name === 'Ant' && (v4 ? o.use_contact_forces : o.include_cfrc_ext_in_observation))
    g.push(['Contact forces', per(s, F6)]);
  if (name.startsWith('Humanoid')) {
    if (on('include_cinert_in_observation'))
      g.push([
        'Body inertia',
        per(s, ['I xx', 'I yy', 'I zz', 'I xy', 'I xz', 'I yz', 'm·x', 'm·y', 'm·z', 'mass']),
      ]);
    if (on('include_cvel_in_observation')) g.push(['Body velocity', per(s, V6)]);
    if (on('include_qfrc_actuator_in_observation')) g.push(['Actuator forces', dof.slice(6 * s)]);
    if (on('include_cfrc_ext_in_observation')) g.push(['Contact forces', per(s, F6)]);
  }
  return g;
}
export function action_names(env) {
  const { mj, model: m } = env.unwrapped;
  return Array.from({ length: m.nu }, (_, i) =>
    (nameOf(mj, m, 19, i) || nameOf(mj, m, 3, m.actuator_trnid[2 * i]) || `motor ${i}`).replace(
      /_/g,
      ' ',
    ),
  );
}
