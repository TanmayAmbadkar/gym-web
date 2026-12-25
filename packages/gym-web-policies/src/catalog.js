// Which network plays which environment, and how it works. The weights are written by hand or worked out from the
// rules of the game; none come from training a network.

const from = (file, name) => async () => (await file())[name]();
const classic = () => import('./hand/classic-control.js');
const box2d = () => import('./hand/box2d.js');
const mujoco = () => import('./hand/mujoco.js');
const toyText = () => import('./hand/toy-text.js');

const hand = (file, name, about) => ({ made: 'hand', about, build: from(file, name) });
const planned = {
  made: 'planned',
  about: 'One switch per situation, wired to the worth of each move, worked out from the rules.',
  build: async (env) => (await toyText()).planned(env),
};
/** v4 and v5 of a robot share a network */
const robot = (id, name, about) => {
  const entry = hand(mujoco, name, about);
  return { [`${id}-v4`]: entry, [`${id}-v5`]: entry };
};
const cartPole = hand(classic, 'cartPole', 'One neuron: push towards the way the pole is falling.');
const LANDING = "Gymnasium's landing rule, rewritten as layers of weights.";
const WALKING = "Gymnasium's walking rule as a network with memory. It often trips.";

export const catalog = {
  'CartPole-v0': cartPole,
  'CartPole-v1': cartPole,
  'MountainCar-v0': hand(
    classic,
    'mountainCar',
    'Pushes right while the speed lies between two curves. Their heights were tuned by random search.',
  ),
  'MountainCarContinuous-v0': hand(
    classic,
    'mountainCarContinuous',
    'One neuron: push the way the car is moving.',
  ),
  'Pendulum-v1': hand(
    classic,
    'pendulum',
    'Swings until there is just enough energy to reach the top, then holds the pole there.',
  ),
  'Acrobot-v1': hand(
    classic,
    'acrobot',
    'One neuron: turn the lower link against the swing of the upper one.',
  ),
  'Blackjack-v1': hand(
    toyText,
    'blackjack',
    'The usual strategy card in two hidden neurons, one for hands with a usable ace.',
  ),
  'FrozenLake-v1': planned,
  'FrozenLake8x8-v1': planned,
  'CliffWalking-v1': planned,
  'CliffWalkingSlippery-v1': planned,
  'Taxi-v4': planned,
  'LunarLander-v3': hand(box2d, 'lunarLander', LANDING),
  'LunarLanderContinuous-v3': hand(box2d, 'lunarLanderContinuous', LANDING),
  'BipedalWalker-v3': hand(box2d, 'bipedalWalker', WALKING),
  'BipedalWalkerHardcore-v3': hand(box2d, 'bipedalWalker', WALKING),
  'CarRacing-v3': hand(
    box2d,
    'carRacing',
    'Filters find the road in the picture, and the driver steers for the middle of it.',
  ),
  ...robot('InvertedPendulum', 'invertedPendulum', 'One neuron: push the cart towards the lean.'),
  ...robot('InvertedDoublePendulum', 'invertedDoublePendulum', 'One neuron holds up both poles.'),
  ...robot('Reacher', 'reacher', 'Pulls the fingertip to the target: force times lever arm.'),
  ...robot(
    'Pusher',
    'pusher',
    'Reaches for the object and leans on it. It rarely gets it to the goal.',
  ),
  ...robot('Swimmer', 'swimmer', 'A two-unit clock sends a wave along the body.'),
  ...robot('Hopper', 'hopper', 'Balances in place on its one foot. It does not hop.'),
  ...robot('Walker2d', 'walker2d', 'Stands still. It does not walk.'),
  ...robot('HalfCheetah', 'halfCheetah', 'A two-unit clock drives a running gait.'),
  ...robot('Ant', 'ant', 'A two-unit clock drives a slow trot, and the legs keep the body level.'),
  ...robot('Humanoid', 'humanoid', 'Holds a standing pose and soon topples. It does not walk.'),
  ...robot(
    'HumanoidStandup',
    'humanoidStandup',
    'Folds at the waist to sit up. It does not stand.',
  ),
};
