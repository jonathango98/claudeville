// One room per project, furnished from what the project is. Robots use a piece by the name of the function that draws it (see iso.js).
import { FLOORS, SCREENS, WALLS, chance, onFloor, onWall, pick, tint } from './kit.js';
import * as f from './kit.js';
import { scene } from './iso.js';
import { ROOMS } from './mine.js';

const { herring, plank, check, concrete } = FLOORS;
const { plain, diamond, stripe, brick, panel } = WALLS;
const { code, bars, video } = SCREENS;
const paint = (rows, colors, bg, scale) => f.pic(rows, colors, bg, scale);

const THEMES = {
  // The front hall every project folder hangs off: keys, mail, coats and a wall of notes.
  '.': { color: '#d9a05a', wall: panel('#c9b48c', '#7d8f6a'), floor: herring('#b9713f'), build({ L, R, F, s }) {
    R(8, 0, 0, f.door, '#a4502f'); R(44, 0, 38, f.corkboard, 44, 34); R(98, 0, 34, f.window, 34, 38, 'city');
    R(46, 1, 0, f.table, 40, 14, 22, '#a8623a'); R(50, 4, 22, f.plant, 0.7, '#e9e0cc'); R(66, 4, 22, f.pile, 3, 12);
    R(98, 2, 0, f.bench, 44); R(104, 16, 0, f.shoes); R(122, 16, 0, f.shoes, '#c8433a');
    L(12, 0, 0, f.bookcase, { w: 44, h: 60, c: '#8f5a3a', rows: [1, 2, 3].map(n => (q, w, h) => { for (let a = 0; a < w; a += 10) { q.box(a, 0, 0, 1, 7, h, '#6b4028'); if (chance(a, n) > 0.3) q.box(a + 2, 2, 0, 6, 5, 3 + chance(a, n) * 6, pick(['#fbf6e8', '#e3bd55', '#a8dcec', '#e59a8a'], a, n)); } }) });
    L(20, 2, 63, f.box, 16, 10, 9); L(40, 2, 63, f.box, 12, 9, 13, '#a9774a');
    L(66, 0, 52, q => { q.box(0, 0, 0, 40, 2, 5, '#7a4d31'); [['#59657a', 24], ['#b5443c', 28], ['#d9a94a', 20]].forEach(([c, h], i) => { q.box(3 + i * 13, 2, -h, 9, 5, h, c); q.box(4 + i * 13, 2, 0, 7, 3, 3, tint(c, 1.15)); }); });
    L(116, 0, 40, f.poster, 24, 30, paint(['..a..', '.aaa.', 'aaaaa', '.bbb.', '.b.b.'], { a: '#d6603a', b: '#fbf6e8' }, '#7fb2a8', 4));
    L(118, 3, 0, q => { q.cyl(7, 7, 0, 6, 17, '#4f7f78'); q.cyl(6, 7, 14, 1, 16, '#2f3f6f', { cast: false }); q.cyl(9, 5, 14, 1, 13, '#b5443c', { cast: false }); });
    F(56, 56, 0, f.rug, 62, 50, '#a8483c', '#e0b060', (u, v) => ((Math.abs(u - 31) + Math.abs(v - 25)) % 14 < 2 ? '#e0b060' : undefined));
    R(74, 40, 0, f.lamp, undefined, 46); F(118, 122, 0, f.mat, 28, 22, '#54433c');
  } },

  ...ROOMS,
};
export const THEMED = Object.keys(THEMES);

// ---- Rooms for projects without a design of their own ----

const LOOKS = [
  { color: '#ff9d6e', wall: diamond('#e0a98a', '#8a4f3f'), floor: herring('#b5683a'), c: '#a8593a', d: '#4f7f9f' },
  { color: '#8fc4ff', wall: panel('#cfe0ea', '#5f7fa8'), floor: plank('#c49a6a'), c: '#e6d3b0', d: '#e0703f' },
  { color: '#a7d67a', wall: stripe('#dfe8c4', '#d3dfb4', '#6f8f4f'), floor: check('#efe6cf', '#9fb87a', 14), c: '#b9835a', d: '#d9604f' },
  { color: '#d6a5f0', wall: plain('#cdb8de', '#7f5f9f'), floor: plank('#a87a5a'), c: '#f3ead8', d: '#ffb14a' },
  { color: '#ffd06a', wall: brick('#c98a68', '#6b4030'), floor: concrete('#a39a92'), c: '#7d5638', d: '#4f8f8a' },
  { color: '#7fe0d0', wall: plain('#7fb5b0', '#3f6f6f'), floor: herring('#d3a56a', 7), c: '#fbf6e8', d: '#d6603a' },
];
// What the folder holds decides the centerpiece.
const CORNERS = {
  robot: ({ F }) => { F(60, 54, 0, f.table, 48, 32, 18, '#c4cad0'); F(66, 58, 18, q => f.arm(q, [[6, 8, 3], [6, 8, 18], [18, 12, 30], [32, 14, 18]])); },
  video: ({ F }) => { F(60, 58, 0, f.tripod, 38); F(92, 62, 0, f.stool); F(96, 65, 14, f.laptop, video(3)); },
  data: ({ F }) => { F(60, 54, 0, f.rack, { w: 24, h: 44 }); F(88, 56, 0, f.cabinet, { h: 32, n: 3 }); },
  web: ({ F }, k) => { F(56, 56, 0, f.table, 48, 28, 18, k.c); F(60, 60, 18, f.laptop, code()); F(84, 62, 18, f.papers, 3, 4); },
  docs: ({ F }, k) => { F(56, 56, 0, f.table, 44, 28, 18, k.c); F(60, 60, 18, f.pile, 5, 16); F(82, 62, 18, f.papers, 5, 5); },
};
export const TAGS = Object.keys(CORNERS);

function freshRoom(name, tags = []) {
  const seed = [...name].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7);
  const k = pick(LOOKS, seed, 3);
  const sky = pick(['garden', 'city', 'hills'], seed, 1);
  const word = name.replace(/[^a-z0-9]/gi, ' ').trim().split(' ')[0].toUpperCase().slice(0, 9);
  return { ...k, build(tools) {
    const { L, R, F } = tools;
    const flip = chance(seed, 6) > 0.5;
    const [A, B] = flip ? [L, R] : [R, L];
    A(8, 0, 0, f.bookcase, { w: 38, h: 60 + (seed % 3) * 9, c: k.c, rows: [seed, seed + 1, seed + 2] });
    A(56, 0, 38, f.window, 36, 38, sky); A(52, 3, 0, f.desk, 50, 24, 24, k.c); A(60, 5, 24, f.monitor, tags.includes('data') ? bars() : code(), 26, 17); A(62, 18, 24, f.keyboard); A(66, 32, 0, f.chair, k.d); A(110, 0, 44, f.clock, 9); A(112, 6, 0, f.plant, 1.2, k.d, '#5f9a4c', seed);
    B(18, 0, 58, f.sign, word || 'HELLO', '#fff4d6', tint(k.d, 0.7)); B(17, 3, 0, f.sofa, 48, k.d, tint(k.d, 1.15)); B(70, 0, 40, f.corkboard, 44, 32, seed); B(68, 3, 0, f.cabinet, { w: 20, h: 28, c: k.d, n: 3 }); B(92, 3, 0, f.crate); B(120, 4, 0, f.lamp);
    F(46, 46, 0, f.rug, 66, 60, tint(k.d, 1.1), k.c);
    CORNERS[TAGS.find(t => tags.includes(t)) ?? 'docs'](tools, k);
    F(122, 122, 0, f.openBox);
  } };
}

export function build(id, name, tags) {
  const theme = THEMES[id] ?? freshRoom(name, tags);
  const Z = 92;
  const s = scene({ Z, wall: onWall(theme.wall(Z)), floor: onFloor(theme.floor) });
  theme.build({
    s,
    R: (a, b, z, draw, ...args) => s.put('R', a, b, z, draw, ...args),
    L: (a, b, z, draw, ...args) => s.put('L', b, a, z, draw, ...args),
    F: (x, y, z, draw, ...args) => s.put('R', x, y, z, draw, ...args),
  });
  return s;
}
export const colorOf = (id, name) => (THEMES[id] ?? freshRoom(name)).color;

// ---- Where rooms go ----

export const ROOM = { w: 316, h: 262, ox: 158, oy: 100 };
// Rows are offset by half a room, so the walls of one row slot in between the floors of the last.
const STEP = { x: 336, y: 212 };
// Rooms fit together as six-sided shapes.
const apart = (p, q) => {
  const [dx, dy] = [Math.abs(p.x - q.x) + 0.01, Math.abs(p.y - q.y) + 0.01]; // rounding must not push neighbors apart
  return dx >= STEP.x || dy >= STEP.y + STEP.x / 4 - dx / 2;
};
// Keeps every room where it was, and gives each new one the free place that makes the house grow least.
function settle(ids, old) {
  const spots = {};
  const clear = p => Object.values(spots).every(q => apart(p, q));
  for (const id of ids) if (old[id] && clear(old[id])) spots[id] = old[id]; // spots saved when rooms could touch may be too close
  for (const id of ids) if (!spots[id]) {
    const all = Object.values(spots);
    const free = all.flatMap(p => [[1, 0], [-1, 0], [0.5, 1], [-0.5, 1], [0.5, -1], [-0.5, -1]]
      .map(([x, y]) => ({ x: p.x + x * STEP.x, y: p.y + y * STEP.y }))).filter(clear);
    const [x0, x1] = [Math.min(...all.map(p => p.x)), Math.max(...all.map(p => p.x))];
    const [y0, y1] = [Math.min(...all.map(p => p.y)), Math.max(...all.map(p => p.y))];
    const size = p => Math.max((Math.max(x1, p.x) - Math.min(x0, p.x) + ROOM.w) / 1.85, Math.max(y1, p.y) - Math.min(y0, p.y) + ROOM.h);
    const far = p => Math.hypot(p.x - (x0 + x1) / 2, p.y - (y0 + y1) / 2);
    spots[id] = free.sort((a, b) => size(a) - size(b) || far(a) - far(b))[0];
  }
  return spots;
}
// The free places near a point for a room: the rows of rooms that continue from the one at `base`. Nearest first.
export function places(spots, id, at, reach, base) {
  const rest = Object.keys(spots).filter(other => other !== id);
  const [row, col] = [Math.round((at.y - base.y) / STEP.y), Math.round((at.x - base.x) / STEP.x)];
  const found = [];
  for (let r = row - reach; r <= row + reach; r++) for (let c = col - reach; c <= col + reach; c++) {
    const spot = { x: base.x + (c + (r & 1) / 2) * STEP.x, y: base.y + r * STEP.y };
    if (rest.every(other => apart(spot, spots[other]))) found.push({ spot, far: Math.hypot(spot.x - at.x, spot.y - at.y) });
  }
  return found.sort((a, b) => a.far - b.far);
}
// The room nearest to a dragged one. The places line up with it, so the dragged room can always go right beside it.
export function nearest(spots, id, dx, dy) {
  const far = p => Math.hypot(p.x - spots[id].x - dx, p.y - spots[id].y - dy);
  return Object.keys(spots).filter(other => other !== id).map(other => spots[other]).sort((a, b) => far(a) - far(b))[0] ?? spots[id];
}
// Moves a room to the free place nearest to where it was dropped.
export function move(spots, id, dx, dy) {
  const base = nearest(spots, id, dx, dy);
  for (let reach = 4; ; reach *= 2) {
    const [best] = places(spots, id, { x: spots[id].x + dx, y: spots[id].y + dy }, reach, base);
    if (best?.far < (reach - 1) * STEP.y) return { ...spots, [id]: best.spot }; // closer than any place not looked at
  }
}
// Where every room goes. `old` holds the spots from last time.
export function layout(ids, old = {}) {
  if (ids.some(id => old[id])) return settle(ids, old);
  const cols = Math.ceil(Math.sqrt(ids.length));
  return Object.fromEntries(ids.map((id, n) => {
    const row = Math.floor(n / cols);
    return [id, { x: (n % cols) * STEP.x + (row % 2) * (STEP.x / 2), y: row * STEP.y }];
  }));
}
// Camera that shows the given spots (each the top left of a room) with room for speech bubbles around it.
export function frame(spots, w, h, top) {
  const x0 = Math.min(...spots.map(p => p.x)) - 14;
  const x1 = Math.max(...spots.map(p => p.x)) + ROOM.w + 14;
  const y0 = Math.min(...spots.map(p => p.y)) - 40;
  const y1 = Math.max(...spots.map(p => p.y)) + ROOM.h + 34;
  const k = Math.min(4, w / (x1 - x0), (h - top) / (y1 - y0));
  return { k, x: w / 2 - ((x0 + x1) / 2) * k, y: top + (h - top) / 2 - ((y0 + y1) / 2) * k };
}

// Moves a speech bubble up until it is clear of everything placed. Whole pixels, because a rounding error here would loop forever.
export function raise(n, placed) {
  let clash;
  while ((clash = placed.find(o => n.x < o.x + o.w && o.x < n.x + n.w && n.y < o.y + o.h + 3 && o.y < n.y + n.h + 3))) n.y = Math.floor(clash.y) - n.h - 3;
}
