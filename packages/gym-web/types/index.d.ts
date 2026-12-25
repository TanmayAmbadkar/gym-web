export type Action = number | Float32Array | Float64Array | number[];
export type Observation = number | number[] | Float32Array | Float64Array;
export type Info = Record<string, any>;
export class Box {
  constructor(
    low: number | number[],
    high: number | number[],
    shape: number[],
    dtype: 'float32' | 'float64' | 'uint8',
  );
  low: Float32Array | Float64Array | Uint8Array;
  high: Float32Array | Float64Array | Uint8Array;
  shape: number[];
  dtype: 'float32' | 'float64' | 'uint8';
  seed(seed: number | bigint): number | bigint;
  sample(): Float32Array | Float64Array | Uint8Array;
  contains(x: any): boolean;
}
export class Discrete {
  constructor(n: number);
  n: number;
  shape: [];
  dtype: 'int64';
  seed(seed: number | bigint): number | bigint;
  sample(mask?: ArrayLike<number>): number;
  contains(x: any): boolean;
}
export class Tuple {
  constructor(spaces: Space[]);
  spaces: Space[];
  sample(): any[];
  contains(x: any): boolean;
}
export type Space = Box | Discrete | Tuple;
export type StepResult = [
  observation: any,
  reward: number,
  terminated: boolean,
  truncated: boolean,
  info: Info,
];
export interface ResetOptions {
  seed?: number | bigint | null;
  options?: Record<string, number> | null;
}
export interface Spec {
  id: string;
  name: string;
  version: number | null;
  kwargs: Record<string, unknown>;
  max_episode_steps: number | null;
  reward_threshold: number | null;
  family: Family;
}
/** Base class for your own environments. */
export class Env {
  readonly np_random: Generator;
  np_random_seed: number | bigint | null;
  readonly unwrapped: this;
  _seed(seed?: number | bigint | null): void;
  close(): void;
}
export class TimeLimit {
  constructor(env: any, max_episode_steps: number | null, spec?: Spec);
  readonly unwrapped: any;
  readonly spec: Spec;
  readonly action_space: any;
  readonly observation_space: any;
  readonly metadata: { render_modes: string[]; render_fps: number };
  reset(options?: ResetOptions): [observation: any, info: Info];
  step(action: Action): StepResult;
  close(): void;
}
export class Generator {
  constructor(seed: number | bigint);
  random(): number;
  uniform(
    low: number | ArrayLike<number>,
    high: number | ArrayLike<number>,
    size?: number,
  ): Float64Array;
  standard_normal(size: number): Float64Array;
  integers(n: number): number;
  choice<T>(items: T[], p?: number[]): T;
}
export interface Family {
  name?: string;
  ready?(options: any, specs: Spec[]): Promise<void>;
  View?(): Promise<any>;
  labels?(env: TimeLimit): { observation: [string, string[]][]; actions: string[] };
  demo?(spec: Spec): Function | undefined;
  keys?(spec: Spec): Record<string, number> | undefined;
  combo?(env: TimeLimit, held: Set<string>, key: string): number | number[] | null;
  turnBased?: boolean;
  realTime?: boolean;
}
/** Load the engine an environment needs. Built-in environments need none. */
export function init(
  id?: string | string[] | null,
  options?: {
    wasmBinary?: Uint8Array | ArrayBuffer;
    wasm?: string | URL;
    aleBinary?: Uint8Array | ArrayBuffer;
    roms?: string | URL;
    onProgress?(fraction: number): void;
  },
): Promise<void>;
/** Keyword arguments keep their Python names. */
export function make(
  id: string,
  kwargs?: { max_episode_steps?: number; [k: string]: unknown },
): TimeLimit;
export function register(spec: {
  id: string;
  entry_point(kwargs: any): any;
  kwargs?: Record<string, unknown>;
  max_episode_steps?: number | null;
  reward_threshold?: number | null;
  family?: Family;
  listed?: boolean;
}): void;
export interface NetworkPolicy {
  (observation: any, t?: number): number | number[];
  network: { readonly summary: string; activations: number[][] | null };
}
/** Offer a network for an environment: it becomes policy="network" in the element. */
export function registerNetwork(id: string, load: (env: TimeLimit) => Promise<NetworkPolicy>): void;
export const networks: Record<string, (env: TimeLimit) => Promise<NetworkPolicy>>;
export function onRegister(f: (id: string) => void): () => void;
export function addonFor(id: string): string | null;
export function np_random(seed?: number | bigint | null): [Generator, number | bigint];
export function generate_random_map(size?: number, p?: number, seed?: number | null): string[];
export const registry: Record<string, Spec>;
export const MAPS: Record<string, string[]>;
