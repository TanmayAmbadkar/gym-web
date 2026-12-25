/** Importing this package adds the Box2D environments to gym-web. */
export function ready(options?: {
  box2dBinary?: Uint8Array | ArrayBuffer;
  rasterBinary?: Uint8Array | ArrayBuffer;
  onProgress?(fraction: number): void;
}): Promise<void>;
