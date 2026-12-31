// A tiny isometric renderer: one ray per art pixel against boxes, cylinders and ellipsoids, then outlines.
// No DOM, so rooms can be tested and previewed without a window.
// World: x runs right-down on screen, y runs left-down, z is up. One unit is one art pixel.
const INK = [30, 20, 26];
const WALL = 5; // wall thickness
const BASE = 9; // floor thickness
const MARGIN = 3;
const CELL = 6; // size of a walking grid cell
export const ROBOT_REACH = 8;
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(n => n / 16 - 0.47);

const parsed = new Map();
export function rgb(hex) {
  let c = parsed.get(hex);
  if (!c) parsed.set(hex, c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)));
  return c;
}
export const chance = (a, b = 0) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5; return x - Math.floor(x); };

export function scene({ X = 150, Y = 150, Z = 92, wall, floor }) {
  const shapes = [];
  const lights = [];
  const suns = [];
  const pieces = []; // what stands or hangs in the room, by the name of the function that draws it
  let frame = { x: 0, y: 0, z: 0, flip: false, deep: 0 };
  let obj = 0;
  const out = (a, b) => (frame.flip ? [frame.x + b, frame.y + a] : [frame.x + a, frame.y + b]);
  const add = shape => { shapes.push({ obj, part: shapes.length + 1, flip: frame.flip, ...shape }); };
  const look = (color, opts) => (typeof color === 'function' ? { color: '#888888', tex: color, ...opts } : { color, ...opts });

  const s = {
    X, Y, Z,
    // Local coordinates: a runs along the wall away from the back corner, b out into the room.
    // Nested pieces turn with whatever they sit in.
    put(wallName, a, b, z, draw, ...args) {
      const before = frame;
      const [x, y] = out(a, b);
      frame = { x, y, z: frame.z + z, flip: before.flip !== (wallName === 'L'), deep: frame.deep + 1 };
      if (!before.deep) pieces.push({ kind: draw.name, obj: ++obj, x, y, flip: frame.flip });
      draw(s, ...args);
      frame = before;
    },
    box(a, b, z, w, d, h, color, opts) {
      const [x0, y0] = out(a, b);
      const [x1, y1] = out(a + w, b + d);
      add({ kind: 'box', x0, x1, y0, y1, z0: frame.z + z, z1: frame.z + z + h, ...look(color, opts) });
    },
    // axis: 'z' stands up, 'a' lies along the wall, 'b' points out of it. (a, b, z) is the middle of its first end.
    cyl(a, b, z, r, len, color, { axis = 'z', r2 = r, ...opts } = {}) {
      const [x, y] = out(a, b);
      const ax = axis === 'z' ? 2 : (axis === 'a') === frame.flip ? 1 : 0;
      const c = [x, y, frame.z + z];
      const lo = c.map((v, i) => (i === ax ? v : v - Math.max(r, r2)));
      const hi = c.map((v, i) => (i === ax ? v + len : v + Math.max(r, r2)));
      add({ kind: 'cyl', ax, c, r, r2, len, x0: lo[0], x1: hi[0], y0: lo[1], y1: hi[1], z0: lo[2], z1: hi[2], ...look(color, opts) });
    },
    ball(a, b, z, ra, rb, rz, color, opts) {
      const [x, y] = out(a, b);
      const [rx, ry] = frame.flip ? [rb, ra] : [ra, rb];
      add({ kind: 'ball', x, y, z: frame.z + z, rx, ry, rz, x0: x - rx, x1: x + rx, y0: y - ry, y1: y + ry, z0: frame.z + z - rz, z1: frame.z + z + rz, ...look(color, opts) });
    },
    light(a, b, z, reach, color = '#ffc774') { const [x, y] = out(a, b); lights.push({ x, y, z: frame.z + z, reach, color: rgb(color) }); },
    sun(a, z, w, h) { suns.push({ flip: frame.flip, a0: (frame.flip ? frame.y : frame.x) + a, w, z0: frame.z + z, h }); },
  };
  const shell = [
    { kind: 'box', x0: 0, x1: X, y0: 0, y1: Y, z0: -BASE, z1: 0, tex: floor, color: '#5b4048', part: -1 },
    { kind: 'box', x0: -WALL, x1: 0, y0: -WALL, y1: Y, z0: -BASE, z1: Z, tex: wall, color: '#5b4048', part: -2, flip: true },
    { kind: 'box', x0: 0, x1: X, y0: -WALL, y1: 0, z0: -BASE, z1: Z, tex: wall, color: '#5b4048', part: -3 },
  ].map(o => ({ ...o, obj: 0, shell: true }));
  return Object.assign(s, { shapes, lights, suns, shell, pieces });
}

// Where the ray through (x, y) at z = 0 comes out of a shape nearest the viewer. Its z doubles as depth.
const hitAt = { z: 0, face: 2, nx: 0, ny: 0, nz: 1 };
function cast(o, x, y) {
  if (o.kind === 'box') {
    const [tx, ty, tz] = [o.x1 - x, o.y1 - y, o.z1];
    const near = Math.min(tx, ty, tz);
    if (near <= Math.max(o.x0 - x, o.y0 - y, o.z0)) return false;
    hitAt.z = near;
    hitAt.face = near === tz ? 2 : near === ty ? 1 : 0;
    return true;
  }
  if (o.kind === 'ball') {
    const [px, py, pz] = [(x - o.x) / o.rx, (y - o.y) / o.ry, -o.z / o.rz];
    const [dx, dy, dz] = [1 / o.rx, 1 / o.ry, 1 / o.rz];
    const A = dx * dx + dy * dy + dz * dz;
    const B = px * dx + py * dy + pz * dz;
    const D = B * B - A * (px * px + py * py + pz * pz - 1);
    if (D < 0) return false;
    const t = (-B + Math.sqrt(D)) / A;
    const n = [(px + t * dx) * dx, (py + t * dy) * dy, (pz + t * dz) * dz];
    const l = Math.hypot(...n);
    Object.assign(hitAt, { z: t, face: 3, nx: n[0] / l, ny: n[1] / l, nz: n[2] / l });
    return true;
  }
  const { ax } = o;
  const p = [x, y, 0];
  const [i, j] = ax === 2 ? [0, 1] : ax === 1 ? [0, 2] : [1, 2];
  const [u, v, k] = [p[i] - o.c[i], p[j] - o.c[j], p[ax] - o.c[ax]];
  const cap = o.len - k; // the far end faces the viewer
  if (Math.hypot(u + cap, v + cap) <= o.r2) { hitAt.z = cap; hitAt.face = ax; return true; }
  const slope = (o.r2 - o.r) / o.len;
  const r0 = o.r + slope * k;
  const A = 2 - slope * slope;
  const B = u + v - r0 * slope;
  const D = B * B - A * (u * u + v * v - r0 * r0);
  if (D < 0) return false;
  const t = (-B + Math.sqrt(D)) / A;
  if (k + t < 0 || k + t > o.len) return false;
  const n = [0, 0, 0];
  const l = Math.hypot(u + t, v + t) || 1;
  n[i] = (u + t) / l; n[j] = (v + t) / l;
  Object.assign(hitAt, { z: t, face: 3, nx: n[0], ny: n[1], nz: n[2] });
  return true;
}

// Is the way from a point to the lamp in the sky blocked? Round shapes count as slightly slimmer boxes.
const SKY = [-0.5, 0.22, 1];
function blocked(o, x, y, z) {
  const slim = o.kind === 'box' ? 0 : 0.14;
  let lo = 0.6;
  let hi = 999;
  for (const [p, d, a, b] of [[x, SKY[0], o.x0, o.x1], [y, SKY[1], o.y0, o.y1], [z, SKY[2], o.z0, o.z1]]) {
    const cut = (b - a) * slim;
    const [t0, t1] = [(a + cut - p) / d, (b - cut - p) / d];
    lo = Math.max(lo, Math.min(t0, t1));
    hi = Math.min(hi, Math.max(t0, t1));
    if (lo >= hi) return false;
  }
  return true;
}

export function render(s) {
  const { X, Y, Z, lights, suns } = s;
  const all = [...s.shell, ...s.shapes];
  const w = X + Y + WALL * 2 + MARGIN * 2;
  const h = Math.ceil((X + Y) / 2) + Z + BASE + WALL + MARGIN * 2;
  const ox = Y + WALL + MARGIN;
  const oy = Z + WALL + MARGIN;
  const size = w * h;
  const depth = new Float32Array(size).fill(-999);
  const which = new Int16Array(size).fill(-1);
  const faces = new Uint8Array(size);
  const normals = new Float32Array(size * 3);
  const bare = new Int16Array(size).fill(-1); // the same for the empty room
  const bareDepth = new Float32Array(size).fill(-999);
  const bareFace = new Uint8Array(size);

  all.forEach((o, n) => {
    const i0 = Math.max(0, Math.floor(o.x0 - o.y1 + ox) - 1);
    const i1 = Math.min(w - 1, Math.ceil(o.x1 - o.y0 + ox) + 1);
    const j0 = Math.max(0, Math.floor((o.x0 + o.y0) / 2 - o.z1 + oy) - 1);
    const j1 = Math.min(h - 1, Math.ceil((o.x1 + o.y1) / 2 - o.z0 + oy) + 1);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const px = i - ox + 0.5;
      const py = j - oy + 0.5;
      if (!cast(o, py + px / 2, py - px / 2)) continue;
      const q = j * w + i;
      if (hitAt.z > depth[q]) {
        depth[q] = hitAt.z; which[q] = n; faces[q] = hitAt.face;
        if (hitAt.face === 3) normals.set([hitAt.nx, hitAt.ny, hitAt.nz], q * 3);
      }
      if (o.shell && hitAt.z > bareDepth[q]) { bareDepth[q] = hitAt.z; bare[q] = n; bareFace[q] = hitAt.face; }
    }
  });

  const lit = new Uint8ClampedArray(size * 4);
  const dim = new Uint8ClampedArray(size * 4);
  const shell = new Uint8ClampedArray(size * 4);
  const owner = new Int16Array(size).fill(-1); // which object a pixel falls in with while a room is being built
  const live = [];
  const casters = s.shapes.filter(o => !o.glow && o.cast !== false && o.z1 - o.z0 > 1);
  const FACE = ['x', 'y', 'top', 'round'];

  function uv(o, face, x, y, z) {
    if (face === 2) return o.flip ? [y - o.y0, x - o.x0] : [x - o.x0, y - o.y0];
    if (face === 1) return [x - o.x0, o.z1 - z];
    if (face === 0) return [o.y1 - y, o.z1 - z];
    return [x - y - (o.x0 - o.y1), o.z1 - z];
  }
  const side = (o, face) => (face > 1 ? FACE[face] : (face === 0) === Boolean(o.flip) ? 'front' : 'side');
  function base(o, face, x, y, z, time) {
    const [u, v] = uv(o, face, x, y, z);
    return rgb(o.tex?.(Math.floor(u), Math.floor(v), side(o, face), time, o) ?? o.color);
  }

  function shade(o, q, face, x, y, z, i, j) {
    const dither = BAYER[(j & 3) * 4 + (i & 3)];
    let f;
    if (o.glow) return [1, 1];
    if (o.shell) f = z < -0.01 && face !== 2 ? [0.8, 1, 1][face] : [0.9, 1, 1][face];
    else if (face === 3) {
      const d = normals[q * 3] * -0.3 + normals[q * 3 + 1] * 0.42 + normals[q * 3 + 2] * 0.86;
      f = 0.66 + Math.round(Math.max(0, d) * 4 + dither * 0.7) / 4 * 0.46;
    } else f = [0.7, 0.86, 1.06][face];
    if (o.shell || face === 2) {
      let sunny = false;
      for (const n of suns) { // light falling in through the windows
        const [far, along] = n.flip ? [x, y] : [y, x];
        const hz = z + far * 0.8;
        const ha = along + far * (n.flip ? 0.25 : -0.25);
        if (far > 2 && hz > n.z0 && hz < n.z0 + n.h && ha > n.a0 && ha < n.a0 + n.w) sunny = true;
      }
      if (z > -0.01 && casters.some(c => c !== o && blocked(c, x, y, z))) f *= 0.74;
      else if (sunny) f *= 1.17;
      if (o.shell && z >= -0.01) { // corners gather a little shade
        const near = face === 2 ? Math.min(x, y) : Math.min(z, face === 0 ? y : x);
        if (near < 9 + dither * 6) f *= 0.93;
      }
    }
    let glow = 0;
    const tint = [0, 0, 0];
    for (const l of lights) {
      const d = 1 - Math.hypot(x - l.x, y - l.y, (z - l.z) * 0.8) / l.reach;
      if (d <= 0) continue;
      const k = Math.max(0, Math.round(d * 5 + dither)) / 5;
      glow += k;
      for (let c = 0; c < 3; c++) tint[c] += (k * l.color[c]) / 255;
    }
    return [f, 0, glow, tint];
  }
  const mix = (c, f, k) => c[k] * f + (f < 1 ? (1 - f) * [34, 12, 44][k] * 0.5 : 0);
  const EVENING = [0.6, 0.6, 0.74];

  function write(target, q, r, g, b) { target[q * 4] = r; target[q * 4 + 1] = g; target[q * 4 + 2] = b; target[q * 4 + 3] = 255; }

  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const q = j * w + i;
    const [bx, by] = [j - oy + 0.5 + (i - ox + 0.5) / 2, j - oy + 0.5 - (i - ox + 0.5) / 2];
    if (bare[q] >= 0) {
      const z = bareDepth[q];
      const c = base(all[bare[q]], bareFace[q], bx + z, by + z, z);
      write(shell, q, ...c);
    }
    // Outlines sit on the farther pixel, so small things keep their full shape.
    const n = which[q];
    const mine = n < 0 ? -1 : all[n].obj;
    let line = 0;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const [a, b] = [i + di, j + dj];
      if (a < 0 || b < 0 || a >= w || b >= h) continue;
      const m = which[b * w + a];
      if (m < 0 || m === n) continue;
      const nearer = depth[b * w + a] > depth[q] - 0.75;
      if (all[m].obj !== mine) { if (nearer && (all[m].obj > mine || depth[b * w + a] > depth[q] + 0.75)) { line = 2; owner[q] = Math.max(owner[q], all[m].obj); } }
      else if (!all[m].soft && depth[b * w + a] > depth[q] + (all[m].shell ? 99 : 1.5)) line = Math.max(line, 1);
    }
    if (n < 0) { if (line) { write(lit, q, ...INK); write(dim, q, ...INK); if (owner[q] < 1) write(shell, q, ...INK); } continue; }
    const o = all[n];
    const face = faces[q];
    const z = depth[q];
    const [x, y] = [bx + z, by + z];
    if (line < 2) owner[q] = o.obj;
    let [f, glows, glow = 0, tint = [0, 0, 0]] = shade(o, q, face, x, y, z, i, j);
    if (!glows && !o.shell && face < 3) { // a lighter rim where two faces of a box meet
      const up = q - w;
      if (face !== 2 && which[up] === n && faces[up] === 2) f *= 1.28;
      else if (face === 0 && which[q - 1] === n && faces[q - 1] === 1) f *= 1.25;
    }
    if (line === 1) f *= 0.6;
    const c = base(o, face, x, y, z);
    const day = [0, 1, 2].map(k => mix(c, f, k) * (glows ? 1 : 1 + Math.min(0.12, glow * 0.12)));
    const eve = [0, 1, 2].map(k => day[k] * (glows ? (o.live ? 0.55 : 1) : Math.min(1.12, EVENING[k] + tint[k] * 0.55)));
    if (line === 2) {
      for (const [target, from] of [[lit, day], [dim, eve]]) write(target, q, ...from.map((v, k) => v * 0.2 + INK[k] * 0.8));
      continue;
    }
    write(lit, q, ...day);
    write(dim, q, ...eve);
    if (o.live) { const [u, v] = uv(o, face, x, y, z); live.push({ q, n: n - s.shell.length, u: Math.floor(u), v: Math.floor(v), side: side(o, face), f }); }
  }
  return { w, h, ox, oy, X, Y, Z, lit, dim, shell, depth, owner, live, objects: s.shapes.at(-1)?.obj ?? 0, ...floorPlan(s, { w, h, ox, oy, depth, owner }) };
}

// Repaints whatever moves on its own (screens, wheels) at a given time.
export function play(room, shapes, target, time) {
  for (const { q, n, u, v, side, f } of room.live) {
    const o = shapes[n];
    const c = rgb(o.tex(u, v, side, time, o) ?? o.color);
    for (let k = 0; k < 3; k++) target[q * 4 + k] = c[k] * f;
  }
}

// ---- Where robots can stand and walk ----

export const middle = (cols, n) => [((n % cols) + 0.5) * CELL, (Math.floor(n / cols) + 0.5) * CELL];

function floorPlan(s, view) {
  const cols = Math.floor(s.X / CELL);
  const rows = Math.floor(s.Y / CELL);
  const solid = s.shapes.filter(o => o.z0 < 26 && o.z1 > 3);
  const open = Array.from({ length: cols * rows }, (_, n) => {
    const [x, y] = middle(cols, n);
    if (x < 10 || y < 10 || x > s.X - 9 || y > s.Y - 9) return false;
    return !solid.some(o => x > o.x0 - ROBOT_REACH && x < o.x1 + ROBOT_REACH && y > o.y0 - ROBOT_REACH && y < o.y1 + ROBOT_REACH);
  });
  // Keep the largest connected area, so every spot can be reached.
  const label = new Int16Array(open.length);
  let best = [];
  for (let n = 0; n < open.length; n++) {
    if (!open[n] || label[n]) continue;
    const area = [n];
    label[n] = 1;
    for (let k = 0; k < area.length; k++) for (const m of around(area[k], cols, rows)) if (open[m] && !label[m]) { label[m] = 1; area.push(m); }
    if (area.length > best.length) best = area;
  }
  const walkable = new Set(best);
  const where = n => middle(cols, n);
  const seen = n => { // how much of a robot standing here is in view
    const [x, y] = where(n);
    const [i, j] = [Math.round(x - y + view.ox), Math.round((x + y) / 2 + view.oy)];
    let clear = 0;
    for (let up = 2; up < 32; up += 6) for (let a = -10; a <= 10; a += 5) if (!(view.depth[(j - up) * view.w + i + a] > up + 6)) clear++;
    return clear / 25;
  };
  const good = best.filter(n => seen(n) > 0.85);
  // Homes are spread out: each next one is as far as possible from the ones before.
  const homes = [];
  const front = [s.X * 0.62, s.Y * 0.62];
  const gap = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
  while (homes.length < Math.min(10, good.length)) {
    const score = homes.length ? n => Math.min(...homes.map(m => gap(where(n), where(m)))) : n => -gap(where(n), front);
    homes.push(good.reduce((a, b) => (score(b) > score(a) ? b : a)));
  }
  return { cols, rows, walkable, homes, uses: usesOf(s, view, best.filter(n => seen(n) > 0.5), where) };
}

// ---- What robots can use ----

// Things a robot stands in front of, and whether that is work or rest.
const STAND = { desk: 'work', counter: 'work', table: 'work', whiteboard: 'work', stove: 'work', printer: 'work', rack: 'work', cabinet: 'work', planter: 'work', van: 'work', assembler: 'work', containers: 'work', servers: 'work', browser: 'work', bigPhone: 'work', camera: 'work', arcade: 'rest', coffeeMachine: 'rest', crabTank: 'rest', bakery: 'rest', wardrobe: 'rest', bookcase: 'rest', fridge: 'rest', water: 'rest', guitar: 'rest' };
// Seats: how far out from the back a robot sits, and how high (its middle and its top if not given).
const SEATS = { chair: { deep: 7, high: 14.5 }, stool: { deep: 6.5 }, barstool: { deep: 6 }, sofa: { deep: 16, high: 13 }, bench: { deep: 8, high: 12.5 }, beanbag: { deep: 13, high: 9 }, seat: { deep: 6, high: 11 }, booth: { deep: 12, high: 13 }, log: {} };

// Each use: the cell to walk to, where the robot ends up (`at`, `lift` off the floor), the way it faces, and the pixels that light up.
function usesOf(s, view, cells, where) {
  const boxes = new Map(s.pieces.map(p => {
    const own = s.shapes.filter(o => o.obj === p.obj);
    const edge = (k, pick) => pick(...own.map(o => o[k]));
    return [p, { x0: edge('x0', Math.min), x1: edge('x1', Math.max), y0: edge('y0', Math.min), y1: edge('y1', Math.max), z0: edge('z0', Math.min), z1: edge('z1', Math.max) }];
  }));
  const over = (a, b, k, by = 0) => Math.min(a[`${k}1`], b[`${k}1`]) - Math.max(a[`${k}0`], b[`${k}0`]) > by;
  const nearest = ([x, y], reach, ok = () => true) => {
    const far = n => Math.hypot(where(n)[0] - x, where(n)[1] - y);
    const near = cells.filter(n => ok(where(n)) && far(n) <= reach);
    return near.length ? near.reduce((a, b) => (far(b) < far(a) ? b : a)) : undefined;
  };
  const litBy = p => { // the piece and whatever rests on it
    const b = boxes.get(p);
    const objs = new Set(s.pieces.filter(q => { const o = boxes.get(q); return q === p || (over(o, b, 'x') && over(o, b, 'y') && Math.abs(o.z0 - b.z1) < 3); }).map(q => q.obj));
    return [...view.owner.keys()].filter(q => objs.has(view.owner[q]));
  };
  const uses = [];
  const manned = new Set(); // desks with a seat of their own
  for (const p of s.pieces) {
    const seat = SEATS[p.kind];
    if (!seat) continue;
    const b = boxes.get(p);
    const at = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2];
    if (seat.deep) at[p.flip ? 0 : 1] = (p.flip ? p.x : p.y) + seat.deep;
    const lift = seat.high ?? b.z1;
    const body = { x0: at[0] - 5, x1: at[0] + 5, y0: at[1] - 5, y1: at[1] + 5, z0: lift + 1, z1: lift + 28 };
    if (s.shapes.some(o => o.obj !== p.obj && ['x', 'y', 'z'].every(k => over(o, body, k, 1)))) continue; // something is on it or in the way
    const [k, side] = p.flip ? ['x', 'y'] : ['y', 'x'];
    const desk = ['chair', 'stool'].includes(p.kind) && s.pieces.find(q => { const o = boxes.get(q); return ['desk', 'counter'].includes(q.kind) && over(o, b, side) && Math.abs(b[`${k}0`] - o[`${k}1`]) < 14; });
    const front = ['sofa', 'bench', 'beanbag'].includes(p.kind); // these have a back to them
    const cell = nearest(at, 32, w => !front || w[p.flip ? 0 : 1] > at[p.flip ? 0 : 1]);
    if (cell === undefined) continue;
    if (desk) manned.add(desk);
    uses.push({ kind: p.kind, plan: desk ? 'work' : 'rest', cell, at, lift, view: desk ? (p.flip ? 'left' : 'back') : 'front', lit: desk ? litBy(desk) : [] });
  }
  for (const p of s.pieces) {
    if (!STAND[p.kind] || manned.has(p)) continue;
    const b = boxes.get(p);
    const out = ROBOT_REACH + CELL / 2;
    const cell = nearest(p.flip ? [b.x1 + out, (b.y0 + b.y1) / 2] : [(b.x0 + b.x1) / 2, b.y1 + out], 14, ([x, y]) => (p.flip ? x > b.x1 : y > b.y1));
    if (cell !== undefined) uses.push({ kind: p.kind, plan: STAND[p.kind], cell, at: where(cell), lift: 0, view: p.flip ? 'left' : 'back', lit: litBy(p) });
  }
  return uses;
}

function around(n, cols, rows) {
  const [c, r] = [n % cols, Math.floor(n / cols)];
  return [c > 0 && n - 1, c < cols - 1 && n + 1, r > 0 && n - cols, r < rows - 1 && n + cols].filter(m => m !== false);
}

// Whether a robot can stand on a cell without touching the others, the ways they are about to walk, or what they are using.
export const SPACE = 24; // floor between the middles of two robots
export const clearOf = (cols, others) => {
  const spots = others.flatMap(o => [o.at, ...o.path.map(n => middle(cols, n)), ...(o.use ? [o.use.at, middle(cols, o.use.cell)] : [])]);
  return n => { const [x, y] = middle(cols, n); return spots.every(([a, b]) => Math.hypot(x - a, y - b) >= SPACE); };
};

// Shortest way between two cells, as cells after the first. Empty when already there, or when there is no free way.
export function route(room, from, to, free = () => true) {
  const back = new Map([[from, undefined]]);
  const queue = [from];
  for (let k = 0; k < queue.length && !back.has(to); k++) for (const m of around(queue[k], room.cols, room.rows)) {
    if (room.walkable.has(m) && !back.has(m) && free(m)) { back.set(m, queue[k]); queue.push(m); }
  }
  const path = [];
  if (back.has(to)) for (let n = to; n !== from; n = back.get(n)) path.unshift(n);
  return path;
}
