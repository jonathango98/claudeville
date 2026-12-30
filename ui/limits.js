// The usage meter: a wood-framed screen like the ones in the rooms, one row per limit.
import { ink, tint, wood } from './kit.js';
import { rgb } from './iso.js';

const SCALE = 2; // screen pixels per art pixel
const [EDGE, ROW, BAR] = [4, 9, 24];
const WOOD = '#a8623a';
const grain = wood(WOOD);

// The 7-day limit only shows once more than half of it is gone.
export const rowsFor = limits => limits.flatMap(({ name, day, week }) => [
  { name, span: '5H', used: day },
  ...(week > 50 ? [{ name: '', span: '7D', used: week }] : []),
]);
const text = used => (used === undefined ? '--' : `${Math.round(used)}%`);

export function drawLimits(canvas, limits) {
  const rows = rowsFor(limits);
  canvas.hidden = !rows.length;
  if (!rows.length) return;
  canvas.setAttribute('aria-label', rows.map(r => `${r.name} ${r.span} ${text(r.used)}`.trim()).join(', '));
  const left = EDGE + 3;
  const span = left + Math.max(...rows.map(r => r.name.length)) * 4 + 3;
  const bar = span + 11;
  const w = bar + BAR + 3 + 15 + 3 + EDGE;
  const h = EDGE * 2 + 3 + rows.length * ROW;
  const color = (x, y) => {
    if (x === 0 || y === 0 || x === w - 1 || y === h - 1) return '#1e141a';
    if (y === 1) return tint(WOOD, 1.3);
    if (x < EDGE - 1 || y < EDGE - 1 || x > w - EDGE || y > h - EDGE) return y === h - 2 ? tint(WOOD, 0.7) : grain(x, y);
    if (x === EDGE - 1 || y === EDGE - 1 || x === w - EDGE || y === h - EDGE) return '#1e141a';
    const n = Math.floor((y - EDGE - 2) / ROW);
    const row = rows[n];
    const v = y - EDGE - 2 - n * ROW;
    if (!row || v < 0) return '#1b2440';
    const { used = 0 } = row;
    const hue = row.used === undefined ? '#9fb4e0' : used >= 80 ? '#ff4d42' : used >= 50 ? '#ffd42e' : '#43c978';
    if (ink(row.name.toUpperCase(), left, 0, x, v)) return '#fff4d6';
    if (ink(row.span, span, 0, x, v)) return '#9fb4e0';
    if (ink(text(row.used).padStart(4), bar + BAR + 3, 0, x, v)) return hue;
    const u = x - bar;
    if (u >= 0 && u < BAR && u % 3 < 2 && v < 6) return Math.floor(u / 3) < Math.ceil((used / 100) * BAR / 3) ? (v ? hue : tint(hue, 1.25)) : '#34406a';
    return '#1b2440';
  };
  Object.assign(canvas, { width: w, height: h });
  Object.assign(canvas.style, { width: `${w * SCALE}px`, height: `${h * SCALE}px` });
  const image = new ImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) image.data.set([...rgb(color(x, y)), 255], (y * w + x) * 4);
  canvas.getContext('2d').putImageData(image, 0, 0);
}
