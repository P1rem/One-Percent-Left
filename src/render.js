import { CONFIG as C } from './config.js';
import { xy } from './map.js';

const N = C.size;
const SPOTS = [
  ['chai', 'C', '#ffb44d'], ['stranger', '?', '#d9a6ff'], ['metroA', 'M', '#4fd2ff'],
  ['metroB', 'M', '#4fd2ff'], ['shop', 'S', '#ff8fb1'], ['friend', 'F', '#7dffb2'],
];

export function drawMap(canvas, run, { all = false } = {}) {
  const g = canvas.getContext('2d');
  const t = canvas.width / N;
  const { city } = run;
  const [px, py] = xy(run.pos), [hx, hy] = xy(city.home);
  const near = (x, y) => Math.abs(x - px) <= 1 && Math.abs(y - py) <= 1;
  const mapped = (x, y) => run.mapBought && Math.abs(x - hx) <= C.shop.radius && Math.abs(y - hy) <= C.shop.radius;
  const lit = (i) => { const [x, y] = xy(i); return all || near(x, y) || mapped(x, y); };
  const mark = (i, letter, colour, faint) => {
    const [x, y] = xy(i);
    g.globalAlpha = faint ? 0.4 : 1;
    g.fillStyle = colour;
    g.beginPath();
    g.arc((x + 0.5) * t, (y + 0.5) * t, t * 0.4, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#0b0e16';
    g.font = `bold ${t * 0.55}px system-ui`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(letter, (x + 0.5) * t, (y + 0.53) * t);
    g.globalAlpha = 1;
  };

  g.fillStyle = '#05070b';
  g.fillRect(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < N * N; i++) {
    if (!lit(i)) continue;
    const [x, y] = xy(i);
    g.fillStyle = city.road[i] ? '#56617d' : '#182033';
    g.fillRect(x * t + 0.5, y * t + 0.5, t - 1, t - 1);
    if (city.works?.includes(i)) {
      g.strokeStyle = '#ff6b5e';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(x * t + 7, y * t + 7); g.lineTo((x + 1) * t - 7, (y + 1) * t - 7);
      g.moveTo((x + 1) * t - 7, y * t + 7); g.lineTo(x * t + 7, (y + 1) * t - 7);
      g.stroke();
    }
  }
  for (const [key, letter, colour] of SPOTS) {
    const i = city.places[key];
    const passed = run.path.includes(i);
    if (lit(i) || passed) mark(i, letter, colour, !lit(i));
  }
  if (lit(city.home)) mark(city.home, 'H', '#c6f36b');
  mark(run.pos, '•', '#ffffff');
}

export function drawGhost(canvas, run, best) {
  drawMap(canvas, run, { all: true });
  const g = canvas.getContext('2d');
  const t = canvas.width / N;
  const line = (path, colour, dash, shift) => {
    g.strokeStyle = colour;
    g.lineWidth = 4;
    g.setLineDash(dash);
    for (let k = 1; k < path.length; k++) {
      const [ax, ay] = xy(path[k - 1]), [bx, by] = xy(path[k]);
      if (Math.abs(ax - bx) + Math.abs(ay - by) !== 1) continue; // metro ride
      g.beginPath();
      g.moveTo((ax + 0.5) * t + shift, (ay + 0.5) * t + shift);
      g.lineTo((bx + 0.5) * t + shift, (by + 0.5) * t + shift);
      g.stroke();
    }
    g.setLineDash([]);
  };
  line(run.path, '#4fd2ff', [], -3);
  line(best, '#c6f36b', [8, 6], 3);
}
