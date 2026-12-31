// One room per project, furnished from what the project is. Robots use a piece by the name of the function that draws it (see iso.js).
import { FLOORS, SCREENS, WALLS, chance, onFloor, onWall, pick, tint } from './kit.js';
import * as f from './kit.js';
import { scene } from './iso.js';
import { ROOMS } from './mine.js';

const { herring, plank, check, concrete } = FLOORS;
const { plain, diamond, stripe, brick, panel } = WALLS;
const { code, bars } = SCREENS;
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
// The main piece for each kind of project: one thing big enough to tell a room by from across the house. It stands on the right, this far along the wall and out from it.
const CORNERS = {
  robot: [90, 8, f.assembler], game: [94, 4, f.arcade], rust: [88, 6, f.crabTank], phone: [94, 8, f.bigPhone], video: [94, 6, f.camera],
  data: [88, 4, f.servers], docker: [88, 5, f.containers], python: [92, 6, f.snake], web: [87, 8, f.browser], docs: [92, 6, f.tomes],
  go: [94, 6, f.gopher], java: [92, 4, f.coffeeMachine], ruby: [92, 5, f.gem], cpp: [90, 8, f.chip],
};
export const TAGS = Object.keys(CORNERS);

function freshRoom(name, tags = [], sign = name) {
  const seed = [...name].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7);
  const k = pick(LOOKS, seed, 3);
  const sky = pick(['garden', 'city', 'hills'], seed, 1);
  const word = sign.replace(/[^a-z0-9]/gi, ' ').trim().split(' ')[0].toUpperCase().slice(0, 9);
  return { ...k, build({ L, R, F }) {
    const desk = (put, a) => { put(a + 4, 0, 38, f.window, 36, 38, sky); put(a, 3, 0, f.desk, 50, 24, 24, k.c); put(a + 8, 5, 24, f.monitor, tags.includes('data') ? bars() : code(), 26, 17); put(a + 10, 18, 24, f.keyboard); put(a + 14, 32, 0, f.chair, k.d); };
    const sofa = (put, a) => { put(a, 3, 0, f.sofa, 48, k.d, tint(k.d, 1.15)); put(a + 2, 0, 36, f.corkboard, 44, 32, seed); put(a + 2, 0, 74, f.sign, word || 'HELLO', '#fff4d6', tint(k.d, 0.7)); };
    const [main = 'docs', second] = tags.filter(tag => CORNERS[tag]);
    const small = a => (second ? [() => { L(a, 3, 0, f.crate); L(a, 4, 14, f.mini, 0.42, CORNERS[second][2]); }] : [() => L(a + 1, 5, 0, f.plant, 1.2, k.d, '#5f9a4c', seed), () => L(a, 3, 0, f.cabinet, { w: 20, h: 28, c: k.d, n: 3 }), () => L(a, 3, 0, f.crate)]).at(second ? 0 : seed % 3)(); // a toy of what else the project is, or just furniture
    const shelves = a => L(a, 0, 0, f.bookcase, { w: 38, h: 60 + (seed % 3) * 9, c: k.c, rows: [seed, seed + 1, seed + 2] });
    if (chance(seed, 6) > 0.5) { sofa(R, 19); shelves(8); desk(L, 53); small(107); L(117, 0, 66, f.clock, 9); L(131, 4, 0, f.lamp); }
    else { desk(R, 30); L(5, 4, 0, f.lamp); small(24); L(34, 0, 64, f.clock, 9); sofa(L, 53); shelves(106); } // a desk in the corner would keep robots from the shelves
    F(46, 50, 0, f.rug, 66, 60, tint(k.d, 1.1), k.c);
    const [along, out, piece] = CORNERS[main];
    R(along, out, 0, piece, ...(main === 'web' ? [k.d] : []));
    F(122, 122, 0, f.openBox);
  } };
}

// `sign` is what the wall says in a room nobody designed: the project's name if not given.
export function build(id, name, tags, sign) {
  const theme = THEMES[id] ?? freshRoom(name, tags, sign);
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
