const MAX_UNITS = 32; // more than this in a layer and only an even spread is drawn

const pick = (values) => {
  const n = values.length;
  if (n <= MAX_UNITS) return [...values.keys()];
  return Array.from({ length: MAX_UNITS }, (_, i) => Math.floor((i * n) / MAX_UNITS));
};

/**
 * Draws a network as columns of units joined by their strongest weights. Units light up with their activity.
 * network needs `activations`, a list of arrays from input to output, and `weight(layer, from, to)`.
 */
export function drawNetwork(canvas, network) {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (!width) return;
  const ratio = devicePixelRatio || 1;
  const w = Math.round(width * ratio);
  if (canvas.width !== w) {
    canvas.width = w;
    canvas.height = Math.round(height * ratio);
  }
  const g = canvas.getContext('2d');
  g.setTransform(ratio, 0, 0, ratio, 0, 0);
  g.clearRect(0, 0, width, height);
  if (!network?.activations) return;

  const columns = network.activations.map((values, c, all) => {
    const units = pick(values);
    const biggest = Math.max(1e-6, ...values.map(Math.abs));
    return units.map((unit, i) => ({
      unit,
      level: values[unit] / biggest,
      x: 16 + (c * (width - 32)) / (all.length - 1),
      y: ((i + 1) * height) / (units.length + 1),
    }));
  });
  const accent = getComputedStyle(canvas).color;
  const negative = getComputedStyle(canvas).getPropertyValue('--_neg') || 'crimson';

  // What each unit passes on: its activity times the weight. Only the strongest few links are drawn.
  for (let c = 1; c < columns.length; c++) {
    const links = columns[c].flatMap((to) =>
      columns[c - 1].map((from) => [
        from,
        to,
        from.level * network.weight(c - 1, from.unit, to.unit),
      ]),
    );
    links.sort((a, b) => Math.abs(b[2]) - Math.abs(a[2]));
    const strongest = Math.abs(links[0]?.[2]) || 1;
    for (const [from, to, flow] of links.slice(0, 48)) {
      g.globalAlpha = 0.6 * Math.abs(flow / strongest);
      g.strokeStyle = flow < 0 ? negative : accent;
      g.beginPath();
      g.moveTo(from.x, from.y);
      g.lineTo(to.x, to.y);
      g.stroke();
    }
  }
  for (const { x, y, level } of columns.flat()) {
    g.globalAlpha = 0.2 + 0.8 * Math.min(1, Math.abs(level));
    g.fillStyle = level < 0 ? negative : accent;
    g.beginPath();
    g.arc(x, y, 3.5, 0, 7);
    g.fill();
  }
  g.globalAlpha = 1;
}
