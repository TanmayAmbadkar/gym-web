import { fmt } from './text.js';

/** Reward for the last 300 steps, as a line. */
export function drawChart(c, history) {
  const w = c.clientWidth;
  const h = c.clientHeight;
  const k = devicePixelRatio || 1;
  const g = c.getContext('2d');
  const H = history;
  const col = getComputedStyle(c).color;
  if (!w) return;
  if (c.width !== Math.round(w * k)) {
    c.width = Math.round(w * k);
    c.height = Math.round(h * k);
  }
  g.setTransform(k, 0, 0, k, 0, 0);
  g.clearRect(0, 0, w, h);
  const lo = Math.min(0, ...H);
  let hi = Math.max(0, ...H);
  if (hi - lo < 1e-9) hi = lo + 1;
  const y = (v) => h - 12 - ((v - lo) / (hi - lo)) * (h - 24);
  const L = 50;
  g.fillStyle = g.strokeStyle = getComputedStyle(c.parentNode).color;
  g.font = '13px system-ui,sans-serif';
  g.textBaseline = 'middle';
  g.fillText(fmt(hi), 8, y(hi));
  g.fillText(fmt(lo), 8, y(lo));
  g.globalAlpha = 0.25;
  g.beginPath();
  g.moveTo(L, y(0));
  g.lineTo(w, y(0));
  g.stroke();
  g.globalAlpha = 1;
  g.strokeStyle = col;
  g.lineWidth = 1.5;
  g.beginPath();
  H.forEach((v, i) => g.lineTo(L + (i / 299) * (w - L - 4), y(v)));
  g.stroke();
}
