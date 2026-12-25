import type { TimeLimit, Action, StepResult } from './index.js';
export type Widget =
  | 'picker'
  | 'view'
  | 'hud'
  | 'camera'
  | 'controls'
  | 'policy'
  | 'code'
  | 'actions'
  | 'network'
  | 'observation'
  | 'reward';
export type PolicyName = 'demo' | 'network' | 'random' | 'zero' | 'manual' | 'code';
export type Policy = (observation: any, t: number, env: TimeLimit) => number | ArrayLike<number>;
export interface GymOptions {
  env?: string;
  widgets?: Widget[];
  policy?: PolicyName | Policy;
  seed?: number | bigint;
  speed?: number | 'max';
  kwargs?: Record<string, unknown>;
  envs?: string[];
  follow?: boolean;
  paused?: boolean;
  wasm?: string;
  roms?: string;
  loading?: 'lazy' | 'eager';
  theme?: Partial<
    Record<
      | 'bg'
      | 'panel'
      | 'ink'
      | 'muted'
      | 'line'
      | 'accent'
      | 'on-accent'
      | 'negative'
      | 'radius'
      | 'font'
      | 'height',
      string
    >
  >;
}
export class GymEnvElement extends HTMLElement {
  env: TimeLimit | null;
  envId: string;
  widgets: Widget[];
  policy: PolicyName | 'custom' | Policy;
  seed: number | bigint | null;
  speed: string | number;
  observation: any;
  action: any;
  t: number;
  reward: number;
  episodeReturn: number;
  readonly playing: boolean;
  enable(...names: Widget[]): void;
  disable(...names: Widget[]): void;
  setPolicy(fn: Policy): void;
  play(): void;
  pause(): void;
  reset(seed?: number | bigint | null): void;
  step(action?: Action): StepResult | undefined;
}
export const WIDGETS: Widget[];
export const DEFAULT_WIDGETS: Widget[];
export const POLICIES: PolicyName[];
export * as gym from './index.js';
export function createGym(target: string | Element, options?: GymOptions): GymEnvElement;
declare global {
  interface HTMLElementTagNameMap {
    'gym-env': GymEnvElement;
  }
}
