// gym-web-policies: neural networks that play gym-web's environments. Load it before or after gym-web.
import { catalog } from './catalog.js';
import { Network } from './network.js';
import { scores } from './scores.js';

export { Network };

/** Every environment there is a network for */
export const ids = Object.keys(catalog);

/**
 * What is known about a network: `made` ('hand', or 'planned' from the rules), `about`, and `score`
 * (`{ mean, min, episodes }`, measured with gym-web).
 */
export function describe(id) {
  const { made, about } = catalog[id] ?? missing(id);
  return { id, made, about, score: scores[id] ?? null };
}

function missing(id) {
  throw new Error(`There is no network for ${id}.`);
}

/**
 * Loads a policy: a function from an observation and the step number to an action, with the network itself in
 * `policy.network`. Some networks have a memory; step 0 clears it, as does `policy.network.reset()`.
 * FrozenLake, CliffWalking and Taxi need the environment too, because their networks are worked out from its rules.
 */
export async function load(id, env = null) {
  const entry = catalog[id] ?? missing(id);
  if (entry.made === 'planned' && !env)
    throw new Error(`load('${id}', env) needs the environment, to work out its rules.`);
  const network = await entry.build(env);
  if (env && !!env.action_space.n !== (network.output === 'argmax'))
    throw new Error(`The network for ${id} was made for its usual action space.`);
  const policy = (observation, t) => {
    if (t === 0) network.reset();
    return network.act(observation);
  };
  policy.network = network;
  return policy;
}

const addon = (core) => ids.forEach((id) => core.registerNetwork?.(id, (env) => load(id, env)));
const hub = (globalThis[Symbol.for('gym-web.addons')] ??= {
  addons: [],
  cores: [],
  add(f) {
    this.addons.push(f);
    this.cores.forEach((c) => f(c));
  },
});
hub.add(addon);
