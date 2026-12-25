// Shows an Atari screen with square, sharp pixels. SPDX-License-Identifier: GPL-2.0-only
export class AtariView {
  constructor(canvas) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d');
  }
  load(env) {
    this.env = env.unwrapped;
    this.update();
  }
  setSize(w, h) {
    const k = Math.min(devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(w * k);
    this.canvas.height = Math.round(h * k);
    this.update();
  }
  update() {
    const {
      env,
      g,
      canvas: { width: W, height: H },
    } = this;
    if (!env?.ale) return;
    const [w, h] = env.size;
    const k = Math.min(W / w, H / h);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#000';
    g.fillRect(0, 0, W, H);
    g.imageSmoothingEnabled = false;
    g.setTransform(k, 0, 0, k, (W - k * w) / 2, (H - k * h) / 2);
    env.draw(g);
  }
  /** env.render() for render_mode='rgb_array' */
  rgb_array() {
    return Uint8Array.from(this.env.ale.getScreenRGB());
  }
  destroy() {}
}
