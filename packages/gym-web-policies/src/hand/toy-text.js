// Networks for the toy text games. Nothing is learned: Blackjack's holds the printed strategy card, and the grid
// worlds' hold the value of every move, worked out from the rules of the game by value iteration.
import { build, constant, inputs, unless, relu } from '../circuit.js';
import { Network } from '../network.js';

/**
 * Two hidden neurons, one for hands with a usable ace and one for hands without. Each compares the hand with the
 * total at which to stop, which depends on the dealer's card (one switch per card).
 */
export function blackjack() {
  const [hand, ...rest] = inputs(13);
  const dealer = rest.slice(0, 11); // dealer[1] is an ace, dealer[10] a ten
  const ace = rest[11];
  const stopHard = [0, 17, 13, 13, 12, 12, 12, 17, 17, 17, 17];
  const stopSoft = [0, 19, 18, 18, 18, 18, 18, 18, 18, 19, 19];
  const short = (stop) => stop.reduce((s, at, card) => s.plus(dealer[card], at), hand.times(-1));
  const hit = relu(unless(short(stopHard), ace, 100)).plus(
    relu(unless(short(stopSoft), constant(1).minus(ace), 100)),
  );
  return build(13, [constant(0.5), hit], { input: { encode: [null, 11, null] }, output: 'argmax' });
}

/** One switch per state, wired straight to the value of each move from there. */
export function planned(env, discount = 0.9999) {
  const { P } = env.unwrapped;
  const moves = P[0].length;
  const value = P.map(() => 0);
  const worth = (outcomes) =>
    outcomes.reduce((v, [p, next, r, end]) => v + p * (r + (end ? 0 : discount * value[next])), 0);
  for (let i = 0; i < 3000; i++) P.forEach((a, s) => (value[s] = Math.max(...a.map(worth))));
  const weights = Float32Array.from(P.flatMap((a) => a.map(worth)));
  return new Network({
    input: { encode: [P.length] },
    layers: [
      {
        inputs: P.length,
        outputs: moves,
        weights,
        bias: new Float32Array(moves),
        activation: 'linear',
      },
    ],
    output: 'argmax',
  });
}
