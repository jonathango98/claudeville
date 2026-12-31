// Furniture for the rooms. Every piece draws in local coordinates: a along the wall, b out into the room, z up.
import { chance } from './iso.js';
export { chance };

const mod = (n, m) => ((n % m) + m) % m;
export function tint(hex, f) {
  return '#' + [1, 3, 5].map(i => Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * f))).toString(16).padStart(2, '0')).join('');
}
export const pick = (list, a, b = 0) => list[Math.floor(chance(a, b) * list.length)];

// ---- Lettering and little pictures ----

const GLYPHS = {
  A: '757555', B: '656566', C: '744447', D: '655556', E: '746447', F: '746444', G: '745557', H: '557555', I: '722227', J: '111157', K: '556555', L: '444447', M: '577555', N: '755555', O: '755557', P: '757444', Q: '755571', R: '756555', S: '747117', T: '722222', U: '555557', V: '555552', W: '555775', X: '552555', Y: '557222', Z: '712447',
  0: '755557', 1: '262227', 2: '717447', 3: '717117', 4: '557111', 5: '747117', 6: '747557', 7: '711222', 8: '757557', 9: '757117', '.': '000002', ':': '020020', '-': '007000', '!': '222202', '/': '112244', '+': '027200', ' ': '000000', '%': '512245',
};
// Is (u, v) inside the lettering? Letters are 3 wide and 6 high.
export function ink(text, x, y, u, v) {
  const [i, row] = [u - x, v - y];
  if (row < 0 || row > 5 || i < 0 || i % 4 === 3) return false;
  const glyph = GLYPHS[text[Math.floor(i / 4)]];
  return Boolean(glyph && (glyph.charCodeAt(row) - 48) & (4 >> (i % 4)));
}
export const pic = (rows, colors, bg, scale = 1) => (u, v) => colors[rows[Math.floor(v / scale)]?.[Math.floor(u / scale)]] ?? bg;
// Uses a picture on the face you look at, and a plain color on the others.
const face = (tex, edge) => (u, v, side, t, o) => (side === 'front' ? tex(u, v, side, t, o) : edge);

// ---- Surfaces ----

export const wood = (c, along = 0) => (u, v) => {
  const [i, j] = along ? [v, u] : [u, v];
  const n = chance(Math.floor(i / 9), j);
  return n > 0.86 ? tint(c, 0.9) : n < 0.1 ? tint(c, 1.07) : c;
};
export const FLOORS = {
  herring: (c, w = 6) => (u, v) => {
    const [i, j] = [Math.floor(u / w), Math.floor(v / w)];
    const k = mod(i - j, 8);
    const flat = k < 4;
    const id = flat ? chance(i - k, j) : chance(i + 50, j + (k - 4) + 90);
    const seam = flat ? mod(v, w) === 0 || (k === 0 && mod(u, w) === 0) : mod(u, w) === 0 || (k === 7 && mod(v, w) === 0);
    return tint(c, seam ? 0.76 : 0.92 + Math.round(id * 3) * 0.055);
  },
  plank: (c, w = 9) => (u, v) => {
    const row = Math.floor(v / w);
    const x = u + Math.floor(chance(row, 3) * 60);
    if (mod(v, w) === 0 || mod(x, 48) === 0) return tint(c, 0.74);
    return tint(c, 0.93 + Math.round(chance(row, Math.floor(x / 48)) * 3) * 0.045 - (chance(Math.floor(u / 7), v) > 0.9 ? 0.06 : 0));
  },
  check: (c, d, w = 12) => (u, v) => (mod(u, w) === 0 || mod(v, w) === 0 ? tint(c, 0.8) : (Math.floor(u / w) + Math.floor(v / w)) % 2 ? c : d),
  tile: (c, w = 15) => (u, v) => (mod(u, w) === 0 || mod(v, w) === 0 ? tint(c, 0.8) : tint(c, 0.97 + chance(Math.floor(u / w), Math.floor(v / w)) * 0.06)),
  carpet: (c, d = tint(c, 0.93)) => (u, v) => (chance(u, v) > 0.72 ? d : c),
  concrete: c => (u, v) => (mod(u, 50) === 0 || mod(v, 50) === 0 ? tint(c, 0.82) : tint(c, 0.97 + Math.round(chance(Math.floor(u / 3), Math.floor(v / 3)) * 2) * 0.025)),
  grass: c => (u, v) => { const n = chance(Math.floor(u / 2), Math.floor(v / 2)); return n > 0.985 ? '#f6e58d' : n > 0.97 ? '#f7f3ea' : tint(c, n > 0.7 ? 1.08 : n < 0.25 ? 0.9 : 1); },
};
const skirt = (v, Z, c) => (v > Z - 6 ? (v === Z - 5 ? tint(c, 1.15) : c) : undefined);
export const WALLS = {
  plain: (c, trim = tint(c, 0.72)) => Z => (u, v) => skirt(v, Z, trim) ?? c,
  diamond: (c, trim = tint(c, 0.72)) => Z => (u, v) => skirt(v, Z, trim) ?? (mod(u + v, 14) === 0 || mod(u - v, 14) === 0 ? tint(c, 0.955) : c),
  stripe: (c, d, trim = tint(c, 0.72)) => Z => (u, v) => skirt(v, Z, trim) ?? (mod(Math.floor(u / 7), 2) ? c : d),
  brick: (c, trim = tint(c, 0.7)) => Z => (u, v) => {
    const row = Math.floor(v / 5);
    const x = u + (row % 2) * 6;
    return skirt(v, Z, trim) ?? (mod(v, 5) === 0 || mod(x, 12) === 0 ? tint(c, 0.84) : tint(c, 0.96 + Math.round(chance(row, Math.floor(x / 12)) * 2) * 0.04));
  },
  // Paneling below, paint above.
  panel: (top, low) => Z => (u, v) => skirt(v, Z, tint(low, 0.8)) ?? (v > Z - 38 ? (v < Z - 35 ? tint(low, 1.14) : mod(u, 10) === 0 ? tint(low, 0.82) : low) : top),
  tiled: (top, low) => Z => (u, v) => (v > Z - 46 ? (mod(u, 8) === 0 || mod(v, 8) === 0 ? tint(low, 0.86) : low) : top),
  board: (c, trim = tint(c, 0.7)) => Z => (u, v) => skirt(v, Z, trim) ?? (mod(v, 11) === 0 ? tint(c, 0.8) : chance(Math.floor(u / 11), v) > 0.88 ? tint(c, 0.93) : c),
};
// The end faces of a wall and its top are plain plaster, not wallpaper.
export const onWall = tex => (u, v, side) => (side === 'front' ? tex(u, v) : side === 'top' ? '#8a6f68' : '#6d5450');
export const onFloor = (tex, edge = '#4a3640') => (u, v, side) => (side === 'top' ? tex(u, v) : v < 2 ? tint(edge, 1.3) : edge);

// ---- Walls ----

const SKIES = {
  garden: (u, v, w, h) => (chance(Math.floor(u / 3), Math.floor(v / 3)) > 0.35 + (h - v) / h * 0.7 ? pick(['#7fb069', '#a7cf86', '#5f9560'], Math.floor(u / 3), Math.floor(v / 3)) : v > h * 0.6 ? '#d8eef0' : '#bfe3ee'),
  city: (u, v, w, h) => { const tower = 0.35 + chance(Math.floor(u / 6), 5) * 0.4; return v > h * tower ? (chance(u, v) > 0.8 ? '#ffe39a' : '#6f86a8') : v > h * 0.5 ? '#f7cfa8' : '#a9cfe8'; },
  hills: (u, v, w, h) => (v > h * 0.7 + Math.sin(u / 5) * 2 ? '#5f8f56' : v > h * 0.45 + Math.sin(u / 4 + 2) * 4 ? '#7d9fb5' : v > h * 0.3 ? '#f3d9b0' : '#a9d3ea'),
  night: (u, v) => (chance(u, v) > 0.96 ? '#fff3c4' : '#26335c'),
};
export function window(s, w = 34, h = 40, sky = 'garden', trim = '#efe3cd') {
  s.box(-2, 0, -2, w + 4, 1.5, h + 4, trim);
  s.box(0, 1.4, 0, w, 0.6, h, face((u, v) => (u === 0 || v === 0 ? '#8fb7c4' : u === Math.floor(w / 2) || v === Math.floor(h * 0.36) ? trim : (u + v) % 23 < 3 && v < h * 0.7 ? '#eaf6f6' : SKIES[sky](u, v, w, h)), trim), { glow: true });
  s.box(-4, 0, -5, w + 8, 5, 3, trim);
  s.sun(0, 0, w, h);
}
export function door(s, c = '#8a5a3c') {
  s.box(-3, 0, 0, 30, 1.6, 63, tint(c, 0.75));
  s.box(0, 0, 0, 24, 2.4, 60, face((u, v) => ((v === 6 || v === 26 || v === 32 || v === 54) && u > 3 && u < 20) || ((u === 4 || u === 19) && ((v > 6 && v < 26) || (v > 32 && v < 54))) ? tint(c, 0.78) : c, c));
  s.ball(20, 3, 28, 1.5, 1.5, 1.5, '#e8c46a');
}
export function poster(s, w, h, tex, frame = '#f3ead8') {
  s.box(0, 0, 0, w, 1.4, h, face((u, v, side, t, o) => (u < 1 || v < 1 || u >= w - 1 || v >= h - 1 ? frame : tex(u - 1, v - 1, side, t, o)), frame));
}
export function sign(s, text, c = '#fff4d6', bg = '#3b3038', w = text.length * 4 + 5) {
  s.box(0, 0, 0, w, 2, 12, face((u, v) => (ink(text, Math.floor((w - text.length * 4 + 1) / 2), 3, u, v) ? c : bg), bg), { glow: true });
}
export function neon(s, text, c = '#ff6fa8') {
  s.box(0, 0, 0, text.length * 4 + 5, 2, 12, face((u, v) => (ink(text, 3, 3, u, v) ? c : u === 0 || v === 0 || v === 11 || u === text.length * 4 + 4 ? tint(c, 0.62) : '#2b1f33'), '#2b1f33'), { glow: true });
  s.light(text.length * 2, 8, 4, 46, c);
}
export function screen(s, w, h, tex, frame = '#2a2a33', depth = 3) {
  s.box(0, 0, 0, w, depth, h, frame);
  s.box(2, depth, 2, w - 4, 0.6, h - 4, face(tex, frame), { glow: true, live: true });
  s.light(w / 2, depth + 6, h / 2, w * 0.9 + 14, '#9fd0ff');
}
export function clock(s, r = 8) {
  s.cyl(0, 0, 0, r, 2, '#3b3038', { axis: 'b' });
  s.cyl(0, 2, 0, r - 1.5, 0.7, (u, v, side, t = 0) => {
    const [x, y] = [u - r, v - r];
    const near = (angle, len) => { const k = x * Math.sin(angle) - y * Math.cos(angle); return k > 0 && k < len && Math.abs(x * Math.cos(angle) + y * Math.sin(angle)) < 0.8; };
    return near(t / 2, r - 3) ? '#c8433a' : near(1, r - 4) ? '#2a2a33' : '#fbf6e8';
  }, { axis: 'b', live: true });
}
export function shelf(s, w, c = '#9a6239', deep = 9) {
  s.box(0, 0, 0, w, deep, 2, wood(c));
  for (const a of [4, w - 6]) s.box(a, 0, -4, 2, deep - 3, 4, tint(c, 0.75));
}
export function whiteboard(s, w, h, tex) {
  s.box(0, 0, 0, w, 2, h, face((u, v) => (u < 1 || v < 1 || u >= w - 1 || v >= h - 1 ? '#8c949c' : tex?.(u, v) ?? '#f4f7f6'), '#8c949c'));
  s.box(4, 0, -2, w - 8, 5, 2, '#8c949c');
}
export function corkboard(s, w, h, seed = 1) {
  s.box(0, 0, 0, w, 2, h, face((u, v) => (u < 2 || v < 2 || u >= w - 2 || v >= h - 2 ? '#7a4d31' : chance(u, v) > 0.8 ? '#c1935c' : '#cfa36b'), '#7a4d31'));
  for (let i = 0; i * 10 + 13 < w; i++) for (let k = 0; k * 11 + 13 < h; k++) {
    const c = pick(['#fbf6e8', '#ffe07a', '#a8dcec', '#ffb3b3', '#c7e6a4'], i + seed * 7, k);
    s.box(4 + i * 10 + chance(i, k) * 2, 2, h - 12 - k * 11 - chance(k, i + seed) * 2, 7, 0.5, 8, face((u, v) => (v === 1 && u === 3 ? '#d6403a' : v > 2 && v % 2 && u > 0 && u < 6 ? tint(c, 0.8) : c), c));
  }
}
export function lights(s, w, colors = ['#ffd76a', '#ff8f7a', '#8fe0c0', '#8fc4ff'], sag = 5) {
  for (let a = 0; a <= w; a += 6) s.ball(a, 2, -Math.sin((a % 36) / 36 * Math.PI) * sag, 1.6, 1.6, 1.9, colors[(a / 6) % colors.length], { glow: true });
  s.light(w / 2, 10, -10, 70);
}

// ---- Books and boxes ----

const SPINES = ['#b5443c', '#d98a3d', '#e3bd55', '#5d8a57', '#3f6f8f', '#6b4f86', '#efe0c4', '#2f4858', '#a8596b'];
export function books(s, w, h = 11, colors = SPINES, seed = 1, deep = 6) {
  let a = 0;
  for (let n = 0; a < w - 1; n++) {
    const thick = Math.min(w - a, 2 + Math.floor(chance(n, seed) * 3));
    const c = pick(colors, n, seed + 4);
    s.box(a, 0, 0, thick, deep, h - Math.floor(chance(n, seed + 9) * 4), face((u, v) => (v === 2 || v === 3 ? tint(c, 1.3) : c), c), { soft: true });
    a += thick;
  }
}
export function pile(s, n = 3, w = 13, colors = SPINES, seed = 2) {
  for (let i = 0; i < n; i++) s.box(chance(i, seed) * 2, chance(i, seed + 1) * 2, i * 3, w - chance(i, seed + 2) * 3, w * 0.7, 3, face((u, v) => (v === 1 ? '#f6ecd6' : pick(colors, i, seed)), pick(colors, i, seed)));
}
// A bookcase. Each row is a function that fills one shelf, or a number to seed ordinary books.
export function bookcase(s, { w = 40, h = 78, deep = 14, c = '#a65a32', rows = [1, 2, 3, 4] } = {}) {
  s.box(0, 0, 0, w, 2, h, tint(c, 0.6));
  s.box(0, 0, 0, 2.5, deep, h, wood(c, 1));
  s.box(w - 2.5, 0, 0, 2.5, deep, h, wood(c, 1));
  const step = (h - 5) / rows.length;
  s.box(0, 0, 0, w, deep, 4, wood(c));
  s.box(-1, 0, h - 2.5, w + 2, deep + 1, 3, wood(tint(c, 1.08)));
  rows.forEach((row, i) => {
    const z = 4 + i * step;
    if (i) s.box(2, 1, z - 2, w - 4, deep - 2, 2, c);
    if (typeof row === 'function') s.put('R', 3, 3, z, row, w - 6, step - 3);
    else s.put('R', 3, 3, z, books, (w - 6) * (0.65 + chance(row, 8) * 0.35), step - 4, SPINES, row, deep - 6);
  });
}
export function box(s, w = 16, d = 14, h = 11, c = '#c49363') {
  s.box(0, 0, 0, w, d, h, (u, v, side) => ((side === 'top' ? v > d / 2 - 2 && v < d / 2 + 2 : u > w / 2 - 2 && u < w / 2 + 2 && v < 4 && side === 'front') ? tint(c, 1.18) : c));
}
export function openBox(s, w = 18, d = 16, h = 12, c = '#b98553', fill = '#5b3b28') {
  s.box(0, 0, 0, w, d, h, (u, v, side) => (side !== 'top' ? c : u < 1 || v < 1 || u >= w - 1 || v >= d - 1 ? tint(c, 1.15) : fill));
  s.box(-5, 1, h - 1, 5, d - 2, 1, tint(c, 1.1));
  s.box(2, d, h - 1, w - 4, 5, 1, tint(c, 1.1));
}
export function crate(s, w = 20, d = 16, h = 14, c = '#c08a4e') {
  s.box(0, 0, 0, w, d, h, (u, v, side) => (side !== 'top' && (v % 5 === 4 || u < 2 || u >= (side === 'front' ? w : d) - 2) ? tint(c, 0.78) : side === 'top' && v % 5 === 4 ? tint(c, 0.8) : c));
}
export function bin(s, w, d, h, c) {
  s.box(0, 0, 0, w, d, h, (u, v, side) => (side !== 'top' ? (v < 2 ? tint(c, 1.2) : c) : u < 1 || v < 1 || u >= w - 1 || v >= d - 1 ? tint(c, 1.2) : chance(u, v) > 0.5 ? '#c9ced2' : '#7c868e'));
}

// ---- Tables and seats ----

export function table(s, w = 40, d = 24, h = 20, c = '#d39a55', { shelf: low } = {}) {
  for (const [a, b] of [[1, 1], [w - 4, 1], [1, d - 4], [w - 4, d - 4]]) s.box(a, b, 0, 3, 3, h - 3, tint(c, 0.8));
  if (low) s.box(2, 2, 5, w - 4, d - 4, 2, tint(c, 0.9));
  s.box(0, 0, h - 3, w, d, 3, wood(c));
}
export function desk(s, w = 52, d = 24, h = 24, c = '#bd6c38') {
  s.box(0, 0, 0, 3, d - 2, h - 3, tint(c, 0.85));
  s.box(w - 17, 1, 0, 16, d - 4, h - 3, face((u, v) => (v % 7 === 0 ? tint(c, 0.68) : v % 7 === 3 && u > 5 && u < 10 ? '#f0d9a8' : c), c));
  s.box(0, 0, 0, w - 16, 2, h - 3, tint(c, 0.7));
  s.box(0, 0, h - 3, w, d, 3, wood(c));
}
export function chair(s, c = '#4d5563') {
  for (const [a, b] of [[7, 1], [7, 13], [1, 7], [13, 7]]) s.ball(a, b, 1.6, 1.6, 1.6, 1.6, '#2a2a33');
  s.box(1, 6.2, 2, 13, 1.6, 1.6, '#3a3d47'); s.box(6.2, 1, 2, 1.6, 13, 1.6, '#3a3d47');
  s.cyl(7, 7, 3, 1.4, 8, '#7b828c');
  s.box(0, 0, 11, 14, 14, 3.5, c);
  s.box(-1, 1, 16, 2.5, 12, 15, c);
}
export function stool(s, c = '#c98a4d', h = 14, seat = c) {
  for (const [a, b] of [[1, 1], [10, 1], [1, 10], [10, 10]]) s.box(a, b, 0, 2, 2, h - 2, tint(c, 0.75));
  s.box(0, 0, h - 2.5, 13, 13, 3, seat);
}
export function barstool(s, c = '#d6403a', h = 16) {
  s.cyl(6, 6, 0, 5, 1.5, '#8c949c'); s.cyl(6, 6, 1, 1.3, h - 3, '#aab2ba'); s.cyl(6, 6, h - 3, 6, 3.5, c);
}
export function sofa(s, w = 50, c = '#5a4640', cushions = '#6d564e') {
  s.box(0, 0, 0, w, 24, 9, tint(c, 0.85));
  s.box(0, 0, 9, w, 7, 14, c);
  const seats = Math.round((w - 12) / 20);
  for (let i = 0; i < seats; i++) s.box(6 + i * ((w - 12) / seats), 7, 9, (w - 12) / seats, 17, 4, cushions);
  s.box(0, 0, 0, 6, 24, 17, c); s.box(w - 6, 0, 0, 6, 24, 17, c);
}
export function beanbag(s, c = '#e0703f') { s.ball(10, 10, 5, 10, 10, 6.5, c); s.ball(7, 6, 10, 6.5, 6.5, 6, tint(c, 1.08)); }
export function bench(s, w = 50, c = '#8a5638') {
  s.box(1, 1, 0, 3, 11, 10, tint(c, 0.8)); s.box(w - 4, 1, 0, 3, 11, 10, tint(c, 0.8));
  s.box(0, 0, 10, w, 13, 2.5, wood(c)); s.box(0, 0, 12, w, 2.5, 13, wood(tint(c, 1.06)));
}
export function rug(s, w, d, c, edge = tint(c, 0.75), pattern) {
  s.box(0, 0, 0, w, d, 0.9, (u, v, side) => (side !== 'top' ? tint(edge, 0.8) : u < 3 || v < 3 || u >= w - 3 || v >= d - 3 ? (u < 1 || v < 1 || u >= w - 1 || v >= d - 1 ? edge : tint(edge, 1.2)) : pattern?.(u, v) ?? (chance(u, v) > 0.82 ? tint(c, 0.93) : c)), { cast: false });
}
export function roundRug(s, r, c, d = tint(c, 0.8)) {
  s.cyl(0, 0, 0, r, 0.9, (u, v, side) => (side === 'top' ? (Math.floor(Math.hypot(u - r + 0.5, v - r + 0.5) / 5) % 2 ? c : d) : tint(d, 0.8)), { cast: false });
}
export function counter(s, w, { d = 22, h = 24, c = '#c98a55', top = '#efe6d5', front } = {}) {
  s.box(0, 1, 0, w, d - 3, h - 3, front ? face(front, tint(c, 0.95)) : face((u, v) => (u % 18 === 0 || v === 1 ? tint(c, 0.74) : u % 18 === 14 && v > 6 && v < 11 ? '#f0d9a8' : c), c));
  s.box(-1, 0, h - 3, w + 2, d, 3, top);
}

// ---- Desk things ----

export function monitor(s, tex, w = 28, h = 19) {
  s.box(w / 2 - 6, 2, 0, 12, 7, 1.4, '#9aa1a8'); s.box(w / 2 - 1.5, 3, 1, 3, 2.5, 6, '#7b828c');
  s.put('R', 0, 4, 5, screen, w, h, tex, '#33343d', 2.5);
}
export function laptop(s, tex, c = '#c4cad0') {
  s.box(0, 3, 0, 20, 13, 1.6, (u, v, side) => (side === 'top' && u > 1 && u < 18 && v > 1 && v < 7 ? ((u + v) % 2 ? '#3a3d47' : '#565b66') : c));
  s.box(0, 1, 1, 20, 2, 14, face((u, v, side, t, o) => (u < 1 || v < 1 || u > 18 || v > 12 ? '#2a2a33' : tex(u - 1, v - 1, side, t, o)), c), { glow: true, live: true });
}
export function keyboard(s, c = '#e9e4da') { s.box(0, 0, 0, 18, 6, 1.4, (u, v, side) => (side === 'top' && v % 2 && u > 0 && u < 17 ? tint(c, u % 2 ? 0.72 : 0.9) : c)); s.box(21, 1, 0, 3, 4.5, 1.6, c); }
export function mug(s, c = '#f3ead8') { s.cyl(2.5, 2.5, 0, 2.4, 4.6, (u, v, side) => (side === 'top' && Math.hypot(u - 2, v - 2) < 2 ? '#5b3b28' : c)); s.box(4.6, 2, 1, 1.6, 1, 2.4, c); }
export function papers(s, seed = 1, n = 3) { for (let i = 0; i < n; i++) s.box(chance(i, seed) * 6, chance(i, seed + 2) * 5, i * 0.5, 9, 11, 0.5, (u, v, side) => (side === 'top' && v % 2 && v > 1 && u > 0 && u < 8 ? '#b9b3a8' : '#fbf6e8'), { cast: false }); }
export function tower(s, c = '#3a3d47') { s.box(0, 0, 0, 10, 20, 22, face((u, v) => (v === 3 && u > 1 && u < 8 ? '#6d7480' : u === 7 && v === 7 ? '#7ce0a0' : v > 12 && v % 2 ? tint(c, 0.7) : c), c)); }
export function plant(s, size = 1, pot = '#c8643c', leaf = '#5f9a4c', seed = 1) {
  s.cyl(6 * size, 6 * size, 0, 3.6 * size, 7 * size, pot, { r2: 5 * size });
  for (let i = 0; i < 15; i++) {
    const [turn, up] = [i * 2.4 + seed, chance(i, seed)];
    const far = (2 + chance(i, seed + 1) * 6) * size;
    s.ball((6 + 0) * size + Math.cos(turn) * far, 6 * size + Math.sin(turn) * far, (9 + up * 13) * size, 3.3 * size, 3.3 * size, 2.7 * size, pick([leaf, tint(leaf, 0.82), tint(leaf, 1.18)], i, seed), { cast: i < 6, soft: true });
  }
}
export function cactus(s, h = 16, pot = '#d98a5d') {
  s.cyl(5, 5, 0, 3.4, 6, pot, { r2: 4.4 });
  s.cyl(5, 5, 6, 3, h, (u, v) => (u % 3 ? '#4f8f5b' : '#6fae72')); s.ball(5, 5, 6 + h, 3, 3, 3, '#5f9f66');
  s.cyl(9, 5, 6 + h * 0.4, 1.7, h * 0.4, '#5f9f66'); s.ball(5, 5, 9 + h, 1.5, 1.5, 1.4, '#ff8fb0');
}
export function flowers(s, w, d, colors, seed = 1, tall = 7) {
  for (let i = 0; i < (w * d) / 26; i++) {
    const [a, b, h] = [chance(i, seed) * w, chance(i, seed + 1) * d, tall * (0.6 + chance(i, seed + 2) * 0.7)];
    s.cyl(a, b, 0, 0.7, h, '#4f8a45', { soft: true, cast: false });
    s.ball(a, b, h, 2.3, 2.3, 1.7, pick(colors, i, seed + 5), { soft: true, cast: false });
    s.ball(a, b, h + 1.3, 1, 1, 0.9, '#ffe07a', { soft: true, cast: false });
  }
}
export function lamp(s, shade = '#ffd98a', h = 50) {
  s.cyl(6, 6, 0, 5, 2, '#3a3038'); s.cyl(6, 6, 2, 1, h - 10, '#5b4a50');
  s.cyl(6, 6, h - 12, 8, 12, shade, { r2: 5, glow: true }); s.light(6, 6, h - 14, 74);
}
export function deskLamp(s, c = '#d6403a') { s.cyl(3, 3, 0, 3, 1.4, c); s.cyl(3, 3, 1, 0.8, 11, '#7b828c'); s.cyl(5, 4, 9, 4, 4.5, c, { r2: 2 }); s.ball(5, 4, 9, 2.4, 2.4, 1.6, '#fff0b8', { glow: true }); s.light(6, 6, 6, 36); }
export function bulb(s, drop = 20, c = '#3a3038') { s.cyl(0, 0, 4, 0.6, drop, '#3a3038'); s.cyl(0, 0, 0, 7, 6, c, { r2: 2 }); s.ball(0, 0, 0, 3, 3, 2.4, '#fff0b8', { glow: true }); s.light(0, 0, -4, 62); }
export function backpack(s, c = '#59657a') { s.box(0, 0, 0, 12, 8, 15, c); s.box(2, 8, 1, 8, 3, 8, tint(c, 1.15)); s.ball(6, 4, 15, 6, 4, 3, c); }
export function shoes(s, c = '#3f6f9f') { for (const b of [0, 5]) { s.box(b * 0.4, b, 0, 9, 3.6, 2.6, c); s.box(b * 0.4, b, 2, 4.5, 3.6, 2.4, tint(c, 1.15)); } }
export function mat(s, w, d, c = '#54433c') { s.box(0, 0, 0, w, d, 0.9, (u, v) => ((u + v) % 3 ? c : tint(c, 0.86)), { cast: false }); }
export function trash(s, c = '#7b828c') { s.cyl(5, 5, 0, 4, 11, c, { r2: 5 }); s.ball(4, 5, 11, 2.6, 2.6, 2.2, '#fbf6e8'); s.ball(7, 6, 11, 2.2, 2.2, 2, '#ffe07a'); }
export function cone(s) { s.box(0, 0, 0, 11, 11, 1.4, '#d9572c'); s.cyl(5.5, 5.5, 1.4, 4, 14, (u, v) => (v > 4 && v < 8 ? '#fbf6e8' : '#ef6c35'), { r2: 0.8 }); }

// ---- Appliances and machines ----

export function fridge(s, c = '#e8e2d2', h = 58) { s.box(0, 0, 0, 24, 22, h, face((u, v) => (v === 19 ? tint(c, 0.65) : u === 3 && ((v > 9 && v < 17) || (v > 22 && v < 36)) ? '#8c949c' : v > 24 && v < 30 && u > 10 && u < 16 ? '#ffb3b3' : v > 32 && v < 37 && u > 14 && u < 20 ? '#ffe07a' : c), c)); }
export function stove(s) {
  s.box(0, 0, 0, 24, 21, 24, (u, v, side) => (side === 'top' ? ([[6, 6], [17, 6], [6, 15], [17, 15]].some(([a, b]) => Math.hypot(u - a, v - b) < 4) ? '#2a2a33' : '#aab2ba') : side === 'front' ? (v < 5 ? (u % 5 === 2 && v === 2 ? '#d6403a' : '#8c949c') : u > 3 && u < 20 && v > 8 && v < 18 ? (v > 14 ? '#ffb45e' : '#4a2f2c') : '#c4cad0') : '#c4cad0'));
}
export function pot(s, c = '#8c949c', soup = '#e59a4a') { s.cyl(5, 5, 0, 5, 7, (u, v, side) => (side === 'top' && Math.hypot(u - 4.5, v - 4.5) < 4 ? soup : c)); s.box(-1.5, 4, 4, 2, 2, 1.4, tint(c, 0.7)); s.box(9.5, 4, 4, 2, 2, 1.4, tint(c, 0.7)); }
export function rack(s, { w = 26, d = 24, h = 70, c = '#2f323c' } = {}) {
  s.box(0, 0, 0, w, d, h, tint(c, 1.1));
  s.box(2, d, 3, w - 4, 0.8, h - 6, face((u, v, side, t = 0) => (v % 8 === 0 ? '#1d1f26' : v % 8 === 4 && u > 1 && u < 9 ? (chance(u + Math.floor(t * 4), v) > 0.5 ? pick(['#7ce0a0', '#6fc3ff', '#ffcf5a'], u, v) : '#3a3f4b') : v % 2 && u > 11 && u < w - 7 ? '#23262e' : '#444a57'), c), { glow: true, live: true });
  s.light(w / 2, d + 5, h / 2, 34, '#7ce0c0');
}
export function cabinet(s, { w = 18, d = 18, h = 46, c = '#8fa0a8', n = 4 } = {}) {
  s.box(0, 0, 0, w, d, h, face((u, v) => { const k = Math.floor(h / n); return v % k === 0 ? tint(c, 0.66) : v % k === 4 && u > w / 2 - 4 && u < w / 2 + 3 ? '#e9edf0' : v % k === 7 && u > w / 2 - 3 && u < w / 2 + 2 ? '#4b5560' : c; }, c));
}
export function tripod(s, h = 36, body = '#2f323c', { lens = '#6fc3ff' } = {}) {
  for (const [a, b] of [[0, 9], [13, 6], [7, 0]]) for (let k = 0; k < 8; k++) s.cyl(7 + (a - 7) * (1 - k / 8), 5 + (b - 5) * (1 - k / 8), (k / 8) * (h - 8), 0.9, (h - 8) / 8 + 0.6, '#4b4f5a', { soft: true });
  s.box(1, 1, h - 8, 12, 8, 9, body); s.cyl(7, 9, h - 4, 3.4, 4, '#1d1f26', { axis: 'b' }); s.cyl(7, 13, h - 4, 2.2, 0.6, lens, { axis: 'b', glow: true });
  s.box(4, 2, h + 1, 6, 4, 2, tint(body, 1.3)); s.ball(12, 9, h - 1, 1, 1, 1, '#ff4d42', { glow: true });
}
export function printer(s, c = '#dfe3e6') { s.box(0, 0, 0, 22, 16, 9, face((u, v) => (v > 4 && v < 7 && u > 3 && u < 18 ? '#3a3d47' : u === 19 && v === 2 ? '#7ce0a0' : c), c)); s.box(4, 2, 9, 14, 3, 7, '#fbf6e8'); s.box(4, 16, 2, 14, 6, 0.8, '#fbf6e8'); }
export function speaker(s, h = 26, c = '#33303a') { s.box(0, 0, 0, 13, 11, h, face((u, v) => { const [d, e] = [Math.hypot(u - 6, v - h * 0.68), Math.hypot(u - 6, v - h * 0.27)]; return d < 2 || e < 1 ? '#c4cad0' : d < 5 ? '#17161b' : e < 3 ? '#17161b' : c; }, c)); }
export function water(s) { s.box(0, 0, 0, 13, 13, 26, face((u, v) => (v === 7 && (u === 3 || u === 9) ? '#d6403a' : v > 9 && v < 15 && u > 1 && u < 11 ? '#aab2ba' : '#eef1f3'), '#eef1f3')); s.cyl(6.5, 6.5, 26, 5.4, 13, (u, v) => (v % 4 ? '#8fd0f0' : '#b9e4f7')); }
export function guitar(s, c = '#d98a3d') { s.cyl(6, 0, 7, 6.5, 3, c, { axis: 'b' }); s.cyl(6, 0, 16, 4.8, 3, c, { axis: 'b' }); s.cyl(6, 3, 12, 2, 0.4, '#3a2520', { axis: 'b' }); s.box(4.8, 2.6, 18, 2.4, 1.6, 18, '#5b3b28'); s.box(4, 2.4, 36, 4, 2, 5, '#3a2520'); }
export function balloon(s, c, h = 40) { s.cyl(0, 0, 0, 0.4, h, '#d8cfc4', { cast: false }); s.ball(0, 0, h + 6, 6, 6, 7.5, c); s.ball(-1.5, 2.5, h + 10, 1.4, 1.4, 1.8, '#ffffff', { glow: true, soft: true }); }
export function bot(s, c = '#e07a3a', size = 1) { // a small toy robot
  const k = size;
  for (const a of [1, 7]) s.box(a * k, 1 * k, 0, 3 * k, 4 * k, 4 * k, '#4b4f5a');
  s.box(0, 0, 4 * k, 11 * k, 6 * k, 8 * k, c);
  s.box(1.5 * k, 0.5 * k, 12.5 * k, 8 * k, 5 * k, 6 * k, tint(c, 1.12));
  for (const a of [3, 6.4]) s.box(a * k, 5.5 * k, 14.5 * k, 1.8 * k, 0.6, 2 * k, '#bff3ff', { glow: true });
  s.cyl(5.5 * k, 3 * k, 18.5 * k, 0.6 * k, 4 * k, '#4b4f5a'); s.ball(5.5 * k, 3 * k, 23 * k, 1.3 * k, 1.3 * k, 1.3 * k, '#ffcf5a', { glow: true });
}
// A robot arm: a list of joints as [a, b, z], drawn as chunky segments.
export function arm(s, joints, c = '#d9dee2', joint = '#4f9fd0', thick = 3.4) {
  joints.forEach((p, i) => {
    const q = joints[i + 1];
    if (q) for (let k = 0; k <= 9; k++) s.ball(...p.map((v, n) => v + (q[n] - v) * (k / 9)), thick, thick, thick, c, { soft: true });
    s.ball(...p, thick + 1, thick + 1, thick + 1, joint);
  });
  const [a, b, z] = joints.at(-1);
  s.box(a - 4, b - 1.5, z - 9, 2, 3, 7, '#3a3d47'); s.box(a + 2, b - 1.5, z - 9, 2, 3, 7, '#3a3d47');
}

// ---- Centerpieces: one big thing that says what a project is ----

export function assembler(s) { // a factory robot arm holding a part
  s.cyl(17, 15, 0, 15, 5, (u, v, side) => (side === 'top' ? '#4b4f5a' : Math.floor(u / 5) % 2 ? '#ffcf3a' : '#2a2a33'));
  s.cyl(17, 15, 5, 9, 7, '#c9d0d6');
  arm(s, [[17, 15, 14], [8, 13, 40], [30, 17, 56], [44, 19, 36]], '#f08a3c', '#33343d', 5);
  s.box(39, 14, 17, 10, 10, 10, '#4aa3ff');
}
export function arcade(s, c = '#7a4fa8') {
  s.box(0, 0, 0, 32, 25, 25, face((u, v) => (v > 8 && v < 18 && u > 7 && u < 25 ? (u < 16 ? '#ffcf3a' : '#ff5546') : c), c));
  s.box(0, 0, 25, 32, 11, 34, c);
  s.box(3, 11, 30, 26, 0.6, 23, face((u, v, side, t = 0) => {
    const [i, j] = [Math.floor(u / 2), Math.floor(v / 2)];
    if (j === 10) return Math.abs(i - 6 - Math.round(Math.sin(t) * 4)) < 2 ? '#7ce0a0' : '#141826';
    const k = i - (Math.floor(t * 2) % 2);
    return j > 0 && j < 7 && j % 2 && k > 0 && k < 11 && k % 3 ? ['#ff86c0', '#ffd42e', '#6fc3ff'][(j - 1) / 2] : '#141826';
  }, '#141826'), { glow: true, live: true });
  s.box(0, 11, 25, 32, 14, 3, '#2a2a33');
  s.cyl(8, 18, 28, 0.9, 5, '#aab2ba'); s.ball(8, 18, 34, 2.4, 2.4, 2.4, '#ff4d42');
  for (const [a, k] of [[17, '#ffd42e'], [22, '#4aa3ff'], [27, '#43c978']]) s.cyl(a, 18, 28, 1.8, 1.4, k, { glow: true });
  s.box(-1, 0, 57, 34, 16, 11, face((u, v) => (ink('PLAY', 10, 3, u, v) ? '#2a2a33' : '#ffd42e'), '#ffb14a'), { glow: true });
  s.light(16, 26, 42, 66, '#ff9de0');
}
const CRAB = ['.o.......o.', 'oo.w...w.oo', 'o..o...o..o', '.ooooooooo.', '..ooooooo..', '.o.ooooo.o.', 'o..o...o..o'];
export function crabTank(s) {
  s.box(0, 0, 0, 52, 26, 15, face((u, v) => (u % 26 === 0 || v === 1 ? '#5b3b28' : u % 26 === 13 && v > 5 && v < 9 ? '#f0d9a8' : '#8a5638'), '#8a5638'));
  s.box(1, 1, 15, 50, 24, 33, (u, v, side, t = 0) => {
    if (side === 'top') return (u + v) % 9 < 2 ? '#d8f4f6' : '#8fd8e4';
    if (v < 2 || v > 31) return '#33343d';
    if (v > 26) return chance(u, v) > 0.7 ? '#e8cf94' : '#d9b973';
    if (side === 'front') {
      const [i, j] = [Math.floor((u - 14 - Math.round(Math.sin(t * 0.8) * 7)) / 2), Math.floor((v - 13) / 2)];
      const c = CRAB[j]?.[i];
      if (c === 'o') return '#f2602c';
      if (c === 'w') return '#ffffff';
    }
    if ((u === 6 || u === 7 + (v % 6 > 2 ? 1 : 0) || u === 43 + (v % 8 > 3 ? 1 : 0)) && v > 14) return '#4f9f5f';
    return (u * 7 + v + Math.floor(t * 8)) % 41 === 0 ? '#e6fbff' : v < 9 ? '#6fc8dc' : '#4fa9c8';
  }, { glow: true, live: true });
  s.box(0, 0, 47, 52, 3, 4, '#33343d');
  s.light(26, 30, 32, 60, '#8fe4ff');
}
export function containers(s) {
  const one = (a, b, z, w, d, c) => s.box(a, b, z, w, d, 17, (u, v, side) => (side === 'top' ? (u % 6 ? c : tint(c, 0.88)) : v < 2 || v > 14 ? tint(c, 0.75) : side === 'front' && u === Math.floor(w / 2) && d > w ? tint(c, 0.6) : u % 4 < 2 ? tint(c, 0.86) : c));
  one(0, 0, 0, 52, 17, '#2f7fc4'); one(0, 18, 0, 52, 17, '#d9572c');
  one(4, 3, 17, 48, 17, '#43a978'); one(-1, 6, 34, 44, 17, '#ffc531');
}
export function servers(s) {
  s.put('R', 0, 0, 0, rack, { w: 26, h: 64 }); s.put('R', 26, 0, 0, rack, { w: 26, h: 48, c: '#4b5a78' });
}
export function snake(s, c = '#3f78b5', d = '#ffd24a') {
  const ring = (r, z, n) => { for (let i = 0; i < n; i++) { const turn = (i / n) * Math.PI * 2; s.ball(20 + Math.cos(turn) * r, 20 + Math.sin(turn) * r, z, 5.4, 5.4, 5, i % 4 < 2 ? c : d, { soft: true }); } };
  ring(16, 5, 26); ring(12.5, 13, 20); ring(9, 21, 15); ring(5, 28, 9);
  for (let k = 0; k < 7; k++) s.ball(20 + k * 0.6, 20 + k * 0.6, 30 + k * 3, 4.6, 4.6, 4, k % 4 < 2 ? c : d, { soft: true });
  s.ball(26, 26, 53, 8, 8, 5.6, c);
  s.ball(33, 25, 56, 2, 2, 2.2, '#ffffff', { glow: true }); s.ball(25, 33, 56, 2, 2, 2.2, '#ffffff', { glow: true });
  s.ball(34.4, 25.6, 56, 1, 1, 1.3, INKY); s.ball(25.6, 34.4, 56, 1, 1, 1.3, INKY);
  s.box(31, 31, 50, 6, 1.4, 1, '#ff4d6a', { cast: false }); s.box(31, 31, 50, 1.4, 6, 1, '#ff4d6a', { cast: false });
}
const INKY = '#1e141a';
export function bigPhone(s) {
  s.box(-3, -2, 0, 38, 16, 5, '#d9d2c4');
  s.box(0, 2, 5, 32, 6, 58, '#2a2a33');
  s.box(2, 8, 8, 28, 0.6, 52, face((u, v, side, t = 0) => {
    if (v < 4) return u > 9 && u < 18 ? '#141826' : '#7fc4ff';
    const [i, j] = [u - 3, v - 7];
    if (i >= 0 && i % 8 < 6 && i < 24 && j >= 0 && j % 9 < 6 && j < 27) return pick(['#ff5546', '#ffd42e', '#43c978', '#ffffff', '#ff86c0', '#7a4fa8'], Math.floor(i / 8), Math.floor(j / 9) + 3);
    if (v > 40 && v < 48 && u > 2 && u < 25) return i % 8 < 6 && v < 47 ? '#eaf6ff' : '#4f93d8';
    return (u + v + Math.floor(t * 6)) % 40 === 0 ? '#a9dcff' : v > 25 ? '#5fa8ec' : '#7fc4ff';
  }, '#2a2a33'), { glow: true, live: true });
  s.light(16, 24, 34, 64, '#9fd0ff');
}
export function camera(s) { // a film camera with its two reels
  for (const [a, b] of [[2, 22], [34, 18], [18, 0]]) for (let k = 0; k < 9; k++) s.cyl(18 + (a - 18) * (1 - k / 9), 12 + (b - 12) * (1 - k / 9), (k / 9) * 28, 1.4, 4, '#7a4d31', { soft: true });
  s.box(4, 5, 28, 28, 14, 17, face((u, v) => (u > 20 && v > 3 && v < 7 ? '#ff4d42' : v === 13 ? '#6d7480' : '#33343d'), '#33343d'));
  s.cyl(13, 19, 36, 6, 6, '#17161b', { axis: 'b' }); s.cyl(13, 25, 36, 7, 2, '#4b4f5a', { axis: 'b' }); s.cyl(13, 27, 36, 4.6, 0.6, '#6fc3ff', { axis: 'b', glow: true });
  for (const [a, z] of [[7, 54], [27, 53]]) s.cyl(a, 9, z, 10, 5, (u, v, side, t = 0) => {
    const [x, y] = [u - 10, v - 10];
    const far = Math.hypot(x, y);
    return far < 2 || (far > 3.5 && far < 8 && Math.cos((Math.atan2(y, x) + t) * 3) > 0.35) ? '#17161b' : '#c4cad0';
  }, { axis: 'b', live: true });
}
export function browser(s, c = '#ff7a5c') {
  for (const a of [4, 46]) s.box(a, 0, 0, 4, 14, 5, '#4b4f5a');
  s.box(0, 4, 5, 54, 5, 44, '#e9e4da');
  s.box(1, 9, 6, 52, 0.6, 42, face((u, v, side, t = 0) => {
    if (v < 7) return [4, 8, 12].some(a => Math.hypot(u - a, v - 3) < 1.6) ? ['#ff5546', '#ffc531', '#43c978'][Math.round(u / 4) - 1] : u > 17 && u < 48 && v > 1 && v < 6 ? '#ffffff' : '#c9c3b8';
    if (v < 20) return u > 5 && u < 25 && (v === 11 || v === 12 || v === 15) ? '#ffffff' : c;
    if (v < 23) return '#fbf6e8';
    const k = Math.floor((u - 3) / 16);
    return (u - 3) % 16 < 14 && u > 2 && u < 51 && v < 39 ? (v < 32 ? ['#8fd0f0', '#ffd98a', '#c7e6a4'][k] : v % 3 ? '#fbf6e8' : '#b9b3a8') : '#fbf6e8';
  }, '#e9e4da'), { glow: true, live: true });
  s.light(27, 26, 26, 66, '#fff0c8');
}
export function tomes(s) { // a tower of giant books with a lit lamp on top
  [['#b5443c', 0, 0, 44, 30], ['#3f6f8f', 4, 2, 38, 28], ['#e3bd55', 1, 1, 40, 27], ['#5d8a57', 6, 3, 33, 25]].forEach(([c, a, b, w, d], i) => {
    s.box(a, b, i * 10, w, d, 10, (u, v, side) => (side === 'top' ? (u > 4 && u < w - 4 && (v === 4 || v === d - 5) ? tint(c, 1.35) : c) : v < 2 || v > 7 ? c : side === 'front' ? (u < 3 ? c : v % 2 ? '#f6ecd6' : '#d9cdb2') : u > 8 && u < d - 8 ? tint(c, 1.35) : c));
  });
  s.put('R', 18, 12, 40, deskLamp);
}

export function gopher(s, c = '#6fcbe0') {
  for (const a of [9, 25]) s.ball(a + 2, 25, 3, 6, 7, 3.4, '#e8c9a0');
  s.ball(19, 15, 25, 17, 14, 25, c); s.ball(19, 17, 42, 15, 13, 14, c);
  for (const a of [6, 32]) { s.ball(a, 12, 54, 4.4, 3.4, 4.4, c); s.ball(a, 14, 54, 2.4, 2.6, 2.4, '#3d8ea3'); s.ball(a + (a < 19 ? -4 : 4), 20, 26, 3.6, 4, 6, '#e8c9a0'); }
  for (const a of [12, 26]) { s.ball(a, 27, 46, 6, 5, 6.4, '#ffffff', { glow: true }); s.ball(a + 1, 31.4, 46, 2.4, 1.8, 2.8, INKY); }
  s.ball(19, 30, 38, 5, 3.6, 3.4, '#e8c9a0'); s.ball(19, 33, 40, 2.6, 1.8, 2, INKY); s.box(16.6, 31, 32, 4.8, 2, 4, '#ffffff');
}
export function coffeeMachine(s, c = '#c8433a') {
  s.box(0, 0, 0, 44, 27, 16, face((u, v) => (u % 22 === 0 || v === 1 ? '#5b3b28' : u % 22 === 11 && v > 5 && v < 9 ? '#f0d9a8' : '#8a5638'), '#8a5638'));
  s.box(2, 2, 16, 40, 23, 4, '#4b4f5a'); s.box(2, 2, 20, 40, 9, 18, tint(c, 0.8));
  s.box(1, 1, 38, 42, 24, 15, face((u, v) => (v === 0 || v === 14 ? '#e9e4da' : Math.hypot(u - 9, v - 7) < 4 ? (Math.hypot(u - 9, v - 7) < 3 ? '#fbf6e8' : '#8c949c') : u > 18 && u < 38 && v > 4 && v < 10 ? (u % 5 < 3 ? '#ffd42e' : c) : c), c));
  for (const a of [12, 31]) { s.cyl(a, 18, 33, 4, 5, '#c4cad0'); s.box(a - 1, 21, 34, 2.4, 9, 2, '#33343d'); s.cyl(a, 18, 25, 0.8, 8, '#6b3f26', { cast: false }); s.put('R', a - 3, 15, 20, mug); }
  for (let i = 0; i < 4; i++) s.put('R', 6 + i * 8, 6, 53, mug, i % 2 ? '#8fd0f0' : '#f3ead8');
  s.light(22, 28, 28, 40);
}
export function gem(s, c = '#e0263c') { // a cut ruby on a stand
  s.box(6, 6, 0, 30, 30, 9, '#4b4f5a'); s.box(9, 9, 9, 24, 24, 3, '#e8c46a');
  const cut = (u, v) => tint(c, [0.72, 1, 1.35, 0.88][Math.floor(u / 7 + 40) % 4]);
  s.cyl(21, 21, 12, 3, 26, cut, { r2: 20, glow: true }); s.cyl(21, 21, 38, 20, 9, (u, v, side) => (side === 'top' ? '#ff9aa6' : tint(c, [1.4, 0.9, 1.15][Math.floor(u / 9 + 30) % 3])), { r2: 12, glow: true });
  s.ball(27, 30, 43, 2, 2, 3, '#ffffff', { glow: true });
  s.light(21, 24, 32, 62, '#ff7a8a');
}
export function chip(s) { // a giant processor on its edge
  s.box(2, 2, 0, 44, 12, 5, '#4b4f5a');
  for (let i = 0; i < 6; i++) { s.box(-3, 5, 11 + i * 7, 54, 3, 3, '#e8c46a'); s.box(5 + i * 7, 5, 5, 3, 3, 52, '#e8c46a'); }
  s.box(0, 3, 8, 48, 7, 46, '#2f7a5a');
  s.box(8, 10, 16, 32, 2, 30, face((u, v, side, t = 0) => (ink('C++', 0, 0, Math.floor((u - 5) / 2), Math.floor((v - 9) / 2)) ? '#ffffff' : u === 1 || v === 1 || u === 30 || v === 28 ? '#6d7480' : v === 25 && u > 3 && u < 28 && u % 4 < 2 ? (Math.floor(t * 4 + u / 4) % 3 ? '#2f7a5a' : '#5fe0b0') : '#23262e'), '#33343d'), { glow: true, live: true });
  s.light(24, 24, 30, 48, '#8ff0c8');
}

// Any piece at a smaller size, like a toy of it.
export function mini(s, k, draw, ...args) {
  const tex = c => (typeof c === 'function' ? (u, v, ...rest) => c(Math.floor(u / k), Math.floor(v / k), ...rest) : c);
  draw({
    ...s,
    box: (a, b, z, w, d, h, c, opts) => s.box(a * k, b * k, z * k, w * k, d * k, h * k, tex(c), opts),
    cyl: (a, b, z, r, len, c, { r2 = r, ...opts } = {}) => s.cyl(a * k, b * k, z * k, r * k, len * k, tex(c), { ...opts, r2: r2 * k }),
    ball: (a, b, z, ra, rb, rz, c, opts) => s.ball(a * k, b * k, z * k, ra * k, rb * k, rz * k, tex(c), opts),
    light: (a, b, z, reach, c) => s.light(a * k, b * k, z * k, reach * k, c),
    put: (wall, a, b, z, piece, ...rest) => s.put(wall, a * k, b * k, z * k, mini, k, piece, ...rest),
  }, ...args);
}

// ---- What screens show. t is undefined while nothing is being worked on. ----

export const SCREENS = {
  code: (bg = '#1f2430') => (u, v, side, t = 0) => {
    const row = Math.floor(v / 2) + Math.floor(t * 2);
    if (v % 2 || u < 1) return bg;
    const start = 1 + Math.floor(chance(row, 1) * 3) * 2;
    return u >= start && u < start + 4 + chance(row, 2) * 15 && chance(row, Math.floor(u / 4)) > 0.18 ? pick(['#ff9d6e', '#8fd694', '#7cc4ff', '#e6d28a', '#d59bf0'], row, Math.floor(u / 5)) : bg;
  },
  wave: (c = '#6fe0b0', bg = '#15202b') => (u, v, side, t = 0, o) => {
    const mid = (o.z1 - o.z0) / 2;
    const y = Math.sin(u / 3 + t * 5) * mid * 0.45 * (0.5 + 0.5 * Math.sin(u / 11 + t));
    return Math.abs(v - mid - y) < 1 ? c : v === Math.floor(mid) || u % 8 === 0 ? tint(bg, 1.6) : bg;
  },
  bars: (colors = ['#ffb627', '#5fc0a8', '#ff7a5c'], bg = '#1b2436') => (u, v, side, t = 0, o) => {
    const h = o.z1 - o.z0;
    const n = Math.floor(u / 5);
    return u % 5 < 3 && h - v < 2 + h * (0.2 + 0.6 * Math.abs(Math.sin(n * 1.7 + t * 0.6))) ? colors[n % colors.length] : v % 6 === 0 ? tint(bg, 1.4) : bg;
  },
  video: (seed = 1) => (u, v, side, t = 0, o) => {
    const h = o.z1 - o.z0;
    const shot = Math.floor(t / 3) + seed;
    const line = h * (0.5 + chance(shot, 2) * 0.2) + Math.sin(u / 6 + shot) * 2;
    const x = u - ((t * 5) % (Math.abs(o.x1 - o.x0) + Math.abs(o.y1 - o.y0) + 10)) + 5;
    if (v > h - 3) return u < ((t * 6) % 60) ? '#ff5546' : '#6d7480';
    if (Math.abs(x) < 3 && v > line - 6 && v < line + 2) return '#33272d';
    return v > line ? pick(['#6fa05a', '#d9a35a', '#4f7fa8'], shot, 6) : pick(['#8fd0f0', '#ffc78f', '#c9a5e0'], shot, 7);
  },
};
