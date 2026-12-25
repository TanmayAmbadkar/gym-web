/** Importing this package adds the MuJoCo environments to gym-web. */
export function ready(options?: {
  wasmBinary?: Uint8Array | ArrayBuffer;
  wasm?: string | URL;
  onProgress?(fraction: number): void;
}): Promise<void>;
