import type { NetworkPolicy, TimeLimit } from 'gym-web';

export interface Layer {
  inputs: number;
  outputs: number;
  /** weights[i * outputs + j] joins input i to unit j */
  weights: ArrayLike<number>;
  bias: ArrayLike<number>;
  activation: 'relu' | 'tanh' | 'linear';
}
export interface NetworkOptions {
  input?: { pick?: number[]; encode?: (number | null)[] };
  layers: Layer[];
  output: 'argmax' | { low: ArrayLike<number>; high: ArrayLike<number> };
  conv?: { size: number; width: number; filters: Float32Array; bias: Float32Array } | null;
  memory?: number[];
}
export class Network {
  constructor(options: NetworkOptions);
  layers: Layer[];
  activations: number[][] | null;
  readonly parameters: number;
  readonly summary: string;
  weight(layer: number, from: number, to: number): number;
  forward(observation: number | ArrayLike<number>): number[];
  act(observation: number | ArrayLike<number>): number | number[];
  reset(): void;
}
export interface Description {
  id: string;
  made: 'hand' | 'planned';
  about: string;
  score: { mean: number; min: number; episodes: number } | null;
}
export const ids: string[];
export function describe(id: string): Description;
export function load(
  id: string,
  env?: TimeLimit | null,
): Promise<NetworkPolicy & { network: Network }>;
