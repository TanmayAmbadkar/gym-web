/** Importing this package adds the Atari environments to gym-web. */
export function ready(
  options?: {
    roms?: string | URL;
    aleBinary?: Uint8Array | ArrayBuffer;
    wasm?: string | URL;
    onProgress?(fraction: number): void;
  },
  specs?: any[],
): Promise<void>;
/** Add game files. Returns the games recognised, such as ['breakout']; throws if none is. */
export function addRoms(
  files: Iterable<File | [name: string, bytes: Uint8Array | ArrayBuffer]>,
): Promise<string[]>;
