// Draws environments that have draw(context) and size: classic control, toy text and Atari.
// Set y_up on the environment to measure from the lower left corner, with smooth edges.
export class CanvasView {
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
  _draw(g, W, H) {
    const { env } = this;
    const [w, h] = env.size;
    const k = Math.min(W / w, H / h);
    const up = !!env.y_up;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, W, H);
    g.imageSmoothingEnabled = up;
    g.setTransform(k, 0, 0, up ? -k : k, (W - k * w) / 2, up ? (H + k * h) / 2 : (H - k * h) / 2);
    g.save();
    g.beginPath();
    g.rect(0, 0, w, h);
    g.clip();
    g.fillStyle = '#fff';
    g.fillRect(0, 0, w, h);
    env.draw(g);
    g.restore();
  }
  update() {
    if (this.env) this._draw(this.g, this.canvas.width, this.canvas.height);
  }
  /** env.render() for render_mode='rgb_array': height x width x 3 */
  rgb_array(width = this.env.size[0], height = this.env.size[1]) {
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    const g = c.getContext('2d');
    this._draw(g, width, height);
    return Uint8Array.from(g.getImageData(0, 0, width, height).data.filter((_, i) => i % 4 !== 3));
  }
  destroy() {}
}
