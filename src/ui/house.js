import { FOLK_TICK_MS, eachFolkRect, eachGlyphRect, folkColors, folkFrame, folkTraits, folkWalkFrame } from '../../node_modules/robofolks/src/core.js';
import { SPACE, clearOf, middle, play, render, rgb, route } from './iso.js';
import { ROOM, build, colorOf, frame, layout, move, nearest, places, raise } from './rooms.js';

const DOT = { needs: '#ff4d42', active: '#ffd42e', waiting: '#dfe8ee' };
const INK = '#1e141a';
const TOP = 52; // height of the bar over the canvas
const SHARP = 3; // art is enlarged this much in whole pixels before it is scaled smoothly to size
const TALL = 4; // robots are enlarged this much, so they stand a third bigger than the art around them
const BUILD = 2; // seconds a room takes to furnish itself
const SHOW = 3.6; // seconds the camera stays on a new project
const SPEED = 26; // robot steps per second
const BODY = { w: 42, h: 50, x: 5, y: 14 }; // a robot's sprite, and where its own grid starts in it
const LINE = 40; // letters on one line of a speech bubble
const TALK = 5; // seconds a robot's speech bubble stays before another one talks
const SURPRISE = 3.8; // seconds a robot stares when it starts needing you
const THINK = 8; // seconds it thinks before it gets to work
const SETTLE = 0.4; // seconds to climb on a seat or off it
const BEAT = 12; // times a second rooms and robots are redrawn
const CONFETTI = ['#ff5546', '#4aa3ff', '#ffc531', '#43c978', '#ff86c0'];
const reduce = matchMedia('(prefers-reduced-motion: reduce)');

const clamp = x => Math.max(0, Math.min(1, x));
const ease = x => x * x * (3 - 2 * x);
const sheet = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });

// The small speech bubble of a robot that needs you while another one talks.
const mark = sheet(17, 21);
for (let y = 0; y < 21; y++) for (let x = 0; x < 17; x++) {
  const tail = y > 15;
  const inside = tail ? Math.abs(x - 8) <= 20 - y : !((x === 0 || x === 16) && (y === 0 || y === 15));
  if (!inside) continue;
  const rim = tail ? Math.abs(x - 8) === 20 - y : x === 0 || y === 0 || x === 16 || (y === 15 && Math.abs(x - 8) > 4);
  const bang = x > 6 && x < 10 && ((y > 2 && y < 10) || y === 11 || y === 12);
  const g = mark.getContext('2d');
  g.fillStyle = rim ? INK : bang ? '#e8342c' : '#ffffff';
  g.fillRect(x, y, 1, 1);
}

export function createHouse(canvas, { onPick, onMenu, onRoomMenu, onMove, onRoom, onZoom, fixed = false }) { // `fixed` keeps the camera and the rooms where they are, for a web page
  const g = canvas.getContext('2d');
  const rooms = new Map();
  const actors = new Map();
  let sessions = [];
  let spots = JSON.parse(localStorage.getItem('spots')) ?? undefined; // where each room stands, so the others stay put when one comes or goes
  let started = false;
  let openKey;
  let focusKey;
  let hoverKey;
  let cam = { x: 0, y: 0, k: 0 };
  let view; // the camera the user chose; undefined shows the picked room, the open session's room, or every room
  let picked; // the room the user clicked
  let zoomed; // the room filling the view
  let w = 0;
  let h = 0;
  let low = 0; // height of the session list covering the bottom
  let targets = [];
  let bits = [];
  let clock = 0;
  let last = performance.now();
  let calm = false; // nothing moves between two beats, so only beats are drawn

  const painters = [0, 1].map(() => {
    const worker = new Worker(new URL('painter.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data: { id, art } }) => {
      const room = rooms.get(id);
      if (!room) return;
      room.art = art;
      room.shapes = build(id, room.name, room.tags).shapes; // the painter can't send back what its screens show
      room.born = clock;
      room.now = new ImageData(art.w, art.h);
      room.flat = sheet(art.w, art.h);
      room.big = sheet(art.w * SHARP, art.h * SHARP);
    };
    return worker;
  });
  let turn = 0;

  // ---- Robots ----

  // What a robot shows now: its session's mood, or a short reaction to a change.
  function moodNow(actor, s) {
    const age = clock - actor.changed;
    if (s.kind === 'needs' && age < SURPRISE) return 'surprised';
    if (s.kind === 'active' && age < THINK) return 'thinking';
    return s.mood;
  }

  // One frame of a robot as plain pixels with an ink outline, so furniture can hide parts of it.
  const brush = sheet(BODY.w, BODY.h).getContext('2d', { willReadFrequently: true });
  function sprite(actor, tick) {
    const seat = !actor.path.length && actor.perch > 0.5 && actor.seat;
    const facing = actor.moving ? actor.view : seat && ['active', 'waiting'].includes(actor.mood) && seat.view !== 'front' ? seat.view : '';
    const sits = Boolean(seat?.lift) && actor.traits.build === 'walker';
    const id = `${actor.moving} ${facing} ${sits} ${actor.mood} ${actor.carrying} ${tick}`;
    if (actor.drawn === id) return actor.pixels;
    actor.drawn = id;
    brush.clearRect(0, 0, BODY.w, BODY.h);
    const state = facing && actor.mood === 'waiting' ? 'active' : actor.mood;
    const pose = actor.moving ? folkWalkFrame(actor.traits, facing, tick)
      : facing ? { ...folkWalkFrame(actor.traits, facing, 1), dy: actor.mood === 'active' && tick % 4 > 1 ? -1 : 0 } // busy with what is in front of it
        : folkFrame(actor.traits, state, tick);
    if (sits) { pose.grid.splice(14, 1); pose.grid.unshift(Array(pose.grid[0].length).fill('.')); } // legs folded
    const put = (x, y, rw, rh, color) => {
      if (!color) return;
      const top = Math.round(y);
      brush.fillStyle = color;
      brush.fillRect(x + BODY.x, top + BODY.y, rw, Math.max(1, Math.round(y + rh) - top));
    };
    eachFolkRect(pose, folkColors(actor.traits, state, pose), put);
    if (actor.carrying) { put(9, -11, 14, 10, '#c49363'); put(15, -11, 2, 10, '#e0b27a'); }
    const body = brush.getImageData(0, 0, BODY.w, BODY.h).data;
    const out = new Uint8ClampedArray(body);
    const solid = (x, y) => x >= 0 && y >= 0 && x < BODY.w && y < BODY.h && body[(y * BODY.w + x) * 4 + 3] > 0;
    for (let y = 0; y < BODY.h; y++) for (let x = 0; x < BODY.w; x++) {
      if (!solid(x, y) && (solid(x + 1, y) || solid(x - 1, y) || solid(x, y + 1) || solid(x, y - 1))) out.set([30, 20, 26, 255], (y * BODY.w + x) * 4);
    }
    if (!actor.carrying) for (const glyph of pose.glyphs) if (glyph.ch !== '!') {
      const color = state === 'waiting' ? [255, 255, 255] : rgb(glyph.color); // white z's show up in a dark room
      eachGlyphRect(glyph, (x, y) => {
        for (const dy of [0, 1]) { const at = ((y + dy + BODY.y) * BODY.w + x + BODY.x) * 4; if (y + dy + BODY.y >= 0) out.set([...color, 255], at); }
      });
    }
    return (actor.pixels = out);
  }

  const onScreen = (art, [x, y]) => [Math.round(x - y + art.ox), Math.round((x + y) / 2 + art.oy)];

  // One robot per room talks at a time, picked at random. Pointing at one silences all the others.
  function speaks(room, s) {
    const pointed = [hoverKey, focusKey].find(key => sessions.some(x => x.key === key));
    if (pointed) return s.key === pointed;
    const group = crew(room);
    if (!group.some(x => x.key === room.talker) || clock > room.talkEnds) {
      const next = group.filter(x => x.key !== room.talker);
      room.talker = (next.length ? next : group)[Math.floor(Math.random() * (next.length || group.length))].key;
      room.talkEnds = clock + TALK;
    }
    return s.key === room.talker;
  }

  function shade({ art, now }, actor) { // its shadow, only on the floor
    const [i, j] = onScreen(art, actor.at);
    for (let y = -6; y <= 6; y++) for (let x = -18; x <= 18; x++) {
      if ((x / 18) ** 2 + (y / 6.5) ** 2 > 1 || i + x < 0 || i + x >= art.w) continue;
      const q = (j + y) * art.w + i + x;
      if (q >= 0 && q < art.depth.length && Math.abs(art.depth[q]) < 1.5) for (let c = 0; c < 3; c++) now.data[q * 4 + c] *= 0.68;
    }
  }

  function stamp(room, b, actor, s, tick, t) {
    const { art } = room;
    const [i, j] = onScreen(art, actor.at);
    const lift = Math.round(actor.lift);
    const drop = reduce.matches ? 0 : Math.round((1 - clamp((clock - actor.born) / 0.45)) ** 2 * 90);
    const hop = s.kind === 'needs' && !drop ? Math.round(Math.abs(Math.sin(t * 5)) * 4) : 0;
    const pixels = sprite(actor, tick);
    actor.canvas ??= sheet(BODY.w * TALL, BODY.h * TALL);
    const body = actor.canvas.getContext('2d');
    const image = (actor.image ??= new ImageData(BODY.w * TALL, BODY.h * TALL));
    const [left, top] = [i * SHARP - (BODY.x + 16) * TALL, (j + 2 - drop - lift) * SHARP - (BODY.y + 32) * TALL];
    image.data.fill(0);
    for (let y = 0; y < image.height; y++) for (let x = 0; x < image.width; x++) {
      const p = (Math.floor(y / TALL) * BODY.w + Math.floor(x / TALL)) * 4;
      if (!pixels[p + 3]) continue;
      const [a, c] = [Math.floor((left + x) / SHARP), Math.floor((top + y) / SHARP)];
      const up = ((BODY.y + 32) * TALL - y) / SHARP; // height over its feet
      if (a < 0 || c < 0 || a >= art.w || c >= art.h || art.depth[c * art.w + a] > up + lift + 7) continue; // behind furniture
      image.data.set(pixels.subarray(p, p + 4), (y * image.width + x) * 4);
    }
    body.putImageData(image, 0, 0);
    b.drawImage(actor.canvas, left, top);
    actor.top = actor.head = j - 50 - drop - lift;
    if (s.kind === 'needs' && !drop && !speaks(room, s)) { // no furniture can cover this
      actor.top = j - 74 - hop - lift;
      b.drawImage(mark, (i - 8) * SHARP, actor.top * SHARP, mark.width * SHARP, mark.height * SHARP);
    }
  }

  // Working robots use desks and machines and now and then haul a box, idle ones use seats, shelves and the like. Any other robot goes to its own spot.
  // A robot only sets off when its whole way is free, and finishes every trip, so robots never meet or block each other halfway.
  function live(room, actor, n, dt, t, others) {
    const { art } = room;
    const homes = art.homes;
    const home = homes[actor.home % homes.length];
    actor.at ??= middle(art.cols, actor.cell);
    const [round, share] = actor.mood === 'active' ? [t / 36 + n * 0.37, 0.75] : [(t + n * 11) / 47, 0.8];
    const plan = reduce.matches || !['active', 'waiting'].includes(actor.mood) ? 'home'
      : actor.mood === 'active' ? (round % 1 < share ? 'work' : 'haul') : round % 1 < share ? 'rest' : 'home';
    const turn = Math.floor(round);
    const task = plan === 'home' ? plan : `${plan} ${turn}`;
    if (!actor.path.length && actor.task !== task && clock >= (actor.retry ?? 0)) {
      actor.retry = clock + 0.5;
      const owned = new Set(others.map(o => homes[o.home % homes.length]));
      const uses = art.uses.filter(u => u.plan === plan && others.every(o => [o.at, o.use?.at ?? o.at, ...o.path.map(m => middle(art.cols, m))].every(([x, y]) => Math.hypot(x - u.at[0], y - u.at[1]) >= SPACE)));
      const goals = plan === 'haul' ? homes.map((_, i) => homes[(actor.home * 3 + 4 + i) % homes.length]).filter(m => m !== home && !owned.has(m)).map(cell => ({ cell }))
        : [...uses.map((_, i) => uses[(actor.home + turn + i) % uses.length]), { cell: home }];
      const free = clearOf(art.cols, others);
      for (const goal of goals) {
        const path = route(art, actor.cell, goal.cell, free);
        if (!path.length && goal.cell !== actor.cell) continue;
        Object.assign(actor, { path, task, use: goal.at && goal });
        break;
      }
    }
    actor.carrying = plan === 'haul' && actor.task === task && !actor.perch;
    // Off the old seat first, then the walk, then onto the new one.
    const on = !actor.path.length && actor.use && (!actor.perch || actor.seat === actor.use);
    if (on) actor.seat = actor.use;
    actor.perch = clamp(actor.perch + (on ? dt : -dt) / SETTLE);
    const stand = middle(art.cols, actor.cell);
    if (actor.seat) {
      actor.at = stand.map((v, k) => v + (actor.seat.at[k] - v) * actor.perch);
      actor.lift = Math.max(0, actor.seat.lift - 2) * ease(actor.perch);
      if (!actor.perch) actor.seat = undefined;
    }
    let left = clock > actor.born + 1 && !actor.perch ? SPEED * dt : 0;
    actor.moving = actor.path.length > 0 && !actor.perch;
    while (left > 0 && actor.path.length) {
      const to = middle(art.cols, actor.path[0]);
      const [dx, dy] = [to[0] - actor.at[0], to[1] - actor.at[1]];
      const far = Math.hypot(dx, dy);
      if (far > 0) actor.view = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'front' : 'back';
      if (far <= left) { actor.at = to; actor.cell = actor.path.shift(); left -= far; }
      else { actor.at = [actor.at[0] + (dx / far) * left, actor.at[1] + (dy / far) * left]; left = 0; }
    }
  }

  // ---- Rooms ----

  const crew = room => sessions.filter(s => s.room === room.id);

  // The room lands, then its furniture drops in piece by piece.
  function assemble(room, age, source) {
    const { art, now } = room;
    now.data.set(art.shell);
    const step = 1.15 / Math.max(1, art.objects);
    const off = Array.from({ length: art.objects + 1 }, (_, n) => { const f = (age - 0.35 - n * step) / 0.4; return f <= 0 ? -1 : Math.round((1 - clamp(f)) ** 2 * 60); });
    for (let q = 0; q < art.owner.length; q++) {
      const o = art.owner[q];
      if (o < 1 || off[o] < 0) continue;
      const to = q - off[o] * art.w;
      if (to < 0) continue;
      for (let c = 0; c < 4; c++) now.data[to * 4 + c] = source[q * 4 + c];
    }
  }

  function compose(room, group, tick, t, dt) {
    const { art, now } = room;
    const age = reduce.matches ? 99 : clock - room.born;
    const busy = group.some(s => s.kind !== 'waiting' || s.finished); // a check mark keeps the light on
    const goal = busy ? 1 : 0;
    room.bright = reduce.matches || room.bright === undefined ? goal : room.bright + Math.max(-dt * 2, Math.min(dt * 2, goal - room.bright));
    const working = group.some(s => s.kind === 'active');
    const still = age > BUILD && !group.length && room.bright === goal;
    if (still && room.settled) return;
    const beat = Math.floor(clock * BEAT);
    if (age > BUILD && room.beat === beat && room.settled !== undefined) return;
    room.beat = beat;
    room.settled = still;
    if (age <= BUILD) assemble(room, age, busy ? art.lit : art.dim);
    else {
      const [from, to] = [art.dim, art.lit];
      if (room.bright === 1) now.data.set(to);
      else if (room.bright === 0) now.data.set(from);
      else for (let q = 0; q < from.length; q++) now.data[q] = from[q] + (to[q] - from[q]) * room.bright;
      if (working && !reduce.matches) play(art, room.shapes, now.data, t);
      for (const s of group) { // what is in use lights up, even in a dark room
        const { seat, perch } = actors.get(s.key) ?? {};
        for (const q of seat?.lit ?? []) for (let c = q * 4; c < q * 4 + 3; c++) {
          const day = now.data[c] + (art.lit[c] - art.dim[c]) * (1 - room.bright);
          now.data[c] += (day * (1.2 + Math.sin(t * 3) * 0.08) - now.data[c]) * perch;
        }
      }
    }
    const here = age <= BUILD ? [] : group.map(s => [actors.get(s.key), s]).filter(([a]) => a?.at && clock >= a.born).sort(([a], [b]) => a.at[0] + a.at[1] - b.at[0] - b.at[1]);
    for (const [actor] of here) shade(room, actor);
    room.flat.getContext('2d').putImageData(now, 0, 0);
    const b = room.big.getContext('2d');
    b.imageSmoothingEnabled = false;
    b.clearRect(0, 0, room.big.width, room.big.height);
    b.drawImage(room.flat, 0, 0, room.big.width, room.big.height);
    for (const [actor, s] of here) stamp(room, b, actor, s, tick, t);
  }

  function burst(x, y) {
    if (reduce.matches) return;
    for (let i = 0; i < 44 && bits.length < 300; i++) bits.push({ x, y, vx: (Math.random() - 0.5) * 150, vy: -40 - Math.random() * 110, age: 0, life: 1 + Math.random(), color: CONFETTI[i % 5] });
  }

  // The outline of a room, for the alarm glow and for clicks.
  const shape = ({ x, y }) => [[158, 0], [314, 78], [314, 182], [158, 261], [2, 182], [2, 78]].map(([a, b]) => [x + a, y + b]);

  const trace = room => { g.beginPath(); shape(room).forEach(q => g.lineTo(...q)); g.closePath(); g.stroke(); };
  // Every free place for a dragged room, and its shadow where it will land.
  function landing() {
    const land = move(spots, drag.room, drag.dx, drag.dy)[drag.room];
    const center = { x: (w / 2 - cam.x) / cam.k - ROOM.w / 2, y: (h / 2 - cam.y) / cam.k - ROOM.h / 2 };
    const reach = Math.ceil(Math.max(w / ROOM.w, h / ROOM.h) / cam.k) + 1;
    const outline = spot => { shape(spot).forEach((q, n) => (n ? g.lineTo(...q) : g.moveTo(...q))); g.closePath(); };
    g.beginPath();
    for (const { spot } of places(spots, drag.room, center, reach, nearest(spots, drag.room, drag.dx, drag.dy))) outline(spot);
    g.strokeStyle = 'rgb(255 255 255 / 0.18)'; g.lineWidth = 1.5 / cam.k; g.stroke();
    g.beginPath();
    outline(land);
    g.fillStyle = 'rgb(0 0 0 / 0.45)'; g.fill();
    g.strokeStyle = 'rgb(255 255 255 / 0.6)'; g.lineWidth = 2 / cam.k; g.stroke();
  }

  // ---- Frame ----

  const short = (text, most = 22) => (text.length <= most ? text : text.slice(0, most - 1) + '…');
  const lit = s => [focusKey, hoverKey].includes(s.key) || s.key === openKey;
  // A name stays on one line while it fits, then splits near its middle, and is cut only past two full lines. What it needs from you, or an overdue status, gets its own line.
  function wrap({ name, overdue, kind, status }) {
    if (overdue || kind === 'needs') return [short(name, LINE), status];
    if (name.length <= LINE) return [name];
    const spaces = [...name.matchAll(/ /g)].map(m => m.index).filter(i => i <= LINE);
    const middle = Math.min(name.length / 2, LINE);
    const at = spaces.length ? spaces.reduce((a, b) => (Math.abs(b - middle) < Math.abs(a - middle) ? b : a)) : LINE;
    return [name.slice(0, at), short(name.slice(at).trim(), LINE)];
  }

  // A speech bubble whose tail ends at (x, y), just over the robot's head.
  function bubble(s, x, y) {
    g.font = '600 12px system-ui';
    const lines = wrap(s);
    const wide = Math.ceil(Math.max(...lines.map(l => g.measureText(l).width))) + 32;
    const high = lines.length * 15 + 9;
    return { key: s.key, lines, lit: lit(s), finished: s.finished, needs: s.kind === 'needs', dot: DOT[s.kind], tip: [x, y], x: Math.round(x - wide / 2), y: Math.round(y - high - 8), w: wide, h: high };
  }

  // Returns whether the camera is still on its way.
  function steerCamera(dt) {
    const all = [...rooms.values()].filter(r => !r.gone);
    if (!all.length) { if (zoomed) onZoom(zoomed = undefined); return false; }
    const fresh = all.find(r => r.show && (!r.art || clock - r.born < SHOW));
    const open = rooms.get(sessions.find(s => s.key === openKey)?.room);
    const chosen = rooms.get(picked);
    const near = chosen ?? fresh ?? open;
    const goal = view ?? frame(near ? [near.goal] : all.map(r => r.goal), w, h - low, TOP);
    if (!view && near === fresh && fresh) { // step back a little, to see where it lands
      const k = goal.k * 0.62;
      Object.assign(goal, { x: w / 2 - ((w / 2 - goal.x) / goal.k) * k, y: (h - low + TOP) / 2 - (((h - low + TOP) / 2 - goal.y) / goal.k) * k, k });
    }
    findZoomed(goal);
    const f = !cam.k || reduce.matches ? 1 : 1 - Math.exp(-dt * (view || chosen ? 14 : 4));
    cam = { k: cam.k + (goal.k - cam.k) * f, x: cam.x + (goal.x - cam.x) * f, y: cam.y + (goal.y - cam.y) * f };
    return Math.abs(goal.k - cam.k) * ROOM.w + Math.abs(goal.x - cam.x) + Math.abs(goal.y - cam.y) > 0.5;
  }

  function findZoomed(goal) {
    const room = roomAt(w / 2, (h - low + TOP) / 2, goal);
    const id = room && goal.k > frame([room.goal], w, h - low, TOP).k * 0.7 ? room.id : undefined;
    if (id !== zoomed) onZoom(zoomed = id);
  }

  function paint(time) {
    requestAnimationFrame(paint);
    if (!document.hasFocus() && time - last < 32) return; // half speed in the background
    if (calm && Math.floor((clock + (time - last) / 1000) * BEAT) === Math.floor(clock * BEAT)) return;
    const dt = Math.min(0.1, (time - last) / 1000);
    last = time;
    clock += dt;
    if (!w || !h) return;
    const t = reduce.matches ? 0 : clock;
    const tick = reduce.matches ? 0 : Math.floor(time / FOLK_TICK_MS);
    const dpr = devicePixelRatio;
    calm = !steerCamera(dt) && !drag;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    if (!cam.k) return;
    targets = [];
    const screen = (x, y) => [cam.x + x * cam.k, cam.y + y * cam.k];
    const names = [];
    const signs = [];
    g.setTransform(dpr * cam.k, 0, 0, dpr * cam.k, dpr * cam.x, dpr * cam.y);
    g.imageSmoothingQuality = 'high';
    const held = drag?.far && spots?.[drag.room] ? drag.room : undefined;
    if (held) landing();
    for (const room of [...rooms.values()].sort((a, b) => (a.id === held) - (b.id === held) || a.y - b.y || a.x - b.x)) {
      const mine = room.id === held;
      const slide = mine || reduce.matches ? 1 : 1 - Math.exp(-dt * 5);
      room.x += (room.goal.x + (mine ? drag.dx : 0) - room.x) * slide;
      room.y += (room.goal.y + (mine ? drag.dy : 0) - room.y) * slide;
      if (!room.art) continue;
      if (room.gone !== undefined || clock - room.born < BUILD || Math.abs(room.goal.x - room.x) + Math.abs(room.goal.y - room.y) > 0.5) calm = false;
      const group = crew(room);
      group.forEach((s, n) => {
        let actor = actors.get(s.key);
        if (actor?.art !== room.art) { // new here
          const others = group.map(x => actors.get(x.key)).filter(a => a?.at && a.art === room.art);
          const taken = new Set(others.map(a => a.home));
          const free = clearOf(room.art.cols, others);
          const { homes, walkable } = room.art;
          let home = homes.findIndex((m, i) => !taken.has(i) && free(m));
          let cell = homes[home];
          if (home < 0) { // every spot is in use, so wait on open floor
            home = 0;
            while (taken.has(home)) home++;
            cell = [...walkable].findLast(free) ?? homes[home % homes.length]; // shortcut: robots overlap once the floor is full, make rooms bigger if that happens
          }
          actors.set(s.key, actor = { art: room.art, perch: 0, lift: 0, home, cell, traits: folkTraits(s.seed), kind: s.kind, born: Math.max(clock, room.born + BUILD) + n * 0.15, view: 'front', path: [] });
        }
        if (actor.kind !== s.kind) actor.changed = clock;
        actor.mood = moodNow(actor, s);
        live(room, actor, n, dt, t, group.map(x => actors.get(x.key)).filter(a => a?.at && a !== actor && a.art === room.art));
        if (actor.kind === 'active' && s.kind === 'waiting' && s.mood !== 'destroyed') { const [i, j] = onScreen(room.art, actor.at); burst(room.x + i, room.y + j - 30); } // work finished
        actor.kind = s.kind;
      });
      const leave = room.gone ? clamp((clock - room.gone) / 0.5) : 0;
      if (leave >= 1) { rooms.delete(room.id); continue; }
      const [sx, sy] = screen(room.x, room.y);
      const inView = sx < w && sy < h && sx + ROOM.w * cam.k > 0 && sy + ROOM.h * cam.k > 0;
      if (inView) compose(room, group, tick, t, dt);
      const arrive = reduce.matches ? 1 : clamp((clock - room.born) / 0.4);
      if (room.show && !room.cheered && clock - room.born > BUILD) { room.cheered = true; burst(room.x + 158, room.y + 110); }
      const lift = (1 - ease(arrive)) * -46 + leave * 46;
      const alarm = group.some(s => s.kind === 'needs');
      if (alarm && !reduce.matches) calm = false;
      g.globalAlpha = ease(arrive) * (1 - leave);
      if (inView) g.drawImage(room.big, room.x, room.y + lift, room.art.w, room.art.h);
      g.globalAlpha = 1;
      if (room.gone) continue;
      const [px, py] = screen(room.x + 158, room.y); // the top corner
      signs.push({ room, x: px, y: py, alarm });
      if (clock - room.born < BUILD) continue;
      for (const s of group) {
        const actor = actors.get(s.key);
        if (clock < actor.born) continue;
        const [i, j] = onScreen(room.art, actor.at);
        const [ax, ay] = screen(room.x + i, room.y + j);
        targets.push({ key: s.key, x0: ax - 22 * cam.k, x1: ax + 22 * cam.k, y0: screen(0, room.y + actor.top)[1], y1: ay + 3 });
        if (speaks(room, s)) names.push(bubble(s, ax, screen(0, room.y + actor.head)[1]));
      }
    }
    g.lineJoin = 'round'; g.strokeStyle = DOT.needs; g.lineWidth = 5 + Math.sin(t * 4) * 1.5;
    for (const { room, alarm } of signs) if (alarm) trace(room); // a red rim you can spot from across the house
    bits = bits.filter(b => (b.age += dt) < b.life);
    if (bits.length) calm = false;
    for (const b of bits) {
      b.vy += 190 * dt; b.x += b.vx * dt; b.y += b.vy * dt;
      g.fillStyle = b.color;
      g.fillRect(Math.round(b.x), Math.round(b.y), 3, 2 + (Math.floor(b.age * 10) % 2));
    }

    // Project names hang just under the top corner of their rooms. Speech bubbles never cover each other or a project name: a later one moves up.
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.textBaseline = 'middle';
    const placed = []; // project names count as taken space, too
    const size = Math.round(Math.max(11, Math.min(17, 15 * cam.k)));
    const plates = signs.map(({ room, x, y, alarm }) => ({ text: short(room.name), x, y, fill: alarm ? '#d3322b' : room.color, color: alarm ? '#ffffff' : INK }));
    for (const { text, x, y, fill, color } of plates) {
      g.font = `700 ${size}px system-ui`;
      const wide = Math.ceil(g.measureText(text).width) + 18;
      const high = size + 9;
      g.fillStyle = fill;
      g.beginPath(); g.roundRect(x - wide / 2, y, wide, high, 5); g.fill();
      g.strokeStyle = INK; g.lineWidth = 2; g.stroke();
      g.fillStyle = color;
      g.fillText(text, x - wide / 2 + 9, y + high / 2 + 0.5);
      placed.push({ x: x - wide / 2, y, w: wide, h: high });
    }
    for (const n of names.sort((a, b) => b.lit - a.lit || b.y - a.y)) {
      raise(n, placed);
      placed.push(n);
      targets.push({ key: n.key, x0: n.x, x1: n.x + n.w, y0: n.y, y1: n.y + n.h });
    }
    g.font = '600 12px system-ui';
    for (const c of placed.filter(o => o.key).reverse()) {
      const y = c.y - (c.needs ? Math.abs(Math.sin(t * 5)) * 4 : 0);
      const [tx, ty] = c.tip;
      const foot = y + c.h;
      g.beginPath();
      g.moveTo(c.x + 9, y); g.arcTo(c.x + c.w, y, c.x + c.w, foot, 9); g.arcTo(c.x + c.w, foot, c.x, foot, 9);
      g.lineTo(tx + 6, foot); g.lineTo(tx, ty); g.lineTo(tx - 6, foot);
      g.arcTo(c.x, foot, c.x, y, 9); g.arcTo(c.x, y, c.x + c.w, y, 9); g.closePath();
      g.fillStyle = c.lit ? '#ffd42e' : '#ffffff'; g.fill();
      g.strokeStyle = INK; g.lineWidth = 2; g.stroke();
      const mid = y + c.h / 2 + 0.5;
      if (c.needs || c.finished) { g.font = '800 14px system-ui'; g.fillStyle = c.needs ? '#e8342c' : '#1f8f4e'; g.fillText(c.needs ? '!' : '✓', c.x + (c.needs ? 11 : 7), mid); g.font = '600 12px system-ui'; }
      else { g.beginPath(); g.arc(c.x + 13, mid, 4.2, 0, 7); g.fillStyle = c.dot; g.fill(); g.lineWidth = 1.2; g.stroke(); }
      g.fillStyle = INK;
      c.lines.forEach((l, i) => g.fillText(l, c.x + 23, mid + (i - (c.lines.length - 1) / 2) * 15));
    }
  }

  // ---- Input ----

  const hit = e => targets.findLast(r => e.offsetX >= r.x0 && e.offsetX <= r.x1 && e.offsetY >= r.y0 && e.offsetY <= r.y1)?.key;
  const roomAt = (sx, sy, { x: cx, y: cy, k } = cam) => {
    const [x, y] = [(sx - cx) / k, (sy - cy) / k];
    return [...rooms.values()].findLast(r => r.art && !r.gone && Math.abs(x - r.x - 158) < 156 && y - r.y > Math.abs(x - r.x - 158) / 2 && y - r.y < 261 - Math.abs(x - r.x - 158) / 2);
  };
  const steer = (next, room) => { view = next; picked = room; calm = false; onMove(Boolean(next || room)); };
  let drag;
  canvas.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    drag = { x: e.offsetX, y: e.offsetY, cam: { ...cam }, far: false, room: zoomed ? undefined : roomAt(e.offsetX, e.offsetY)?.id }; // a room filling the view pans instead
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', e => {
    if (drag && !fixed) {
      const [dx, dy] = [e.offsetX - drag.x, e.offsetY - drag.y];
      if (Math.hypot(dx, dy) > 4) drag.far = true;
      if (drag.far && drag.room) Object.assign(drag, { dx: (e.offsetX - cam.x) / cam.k - (drag.x - drag.cam.x) / drag.cam.k, dy: (e.offsetY - cam.y) / cam.k - (drag.y - drag.cam.y) / drag.cam.k });
      else if (drag.far) { steer({ k: drag.cam.k, x: drag.cam.x + dx, y: drag.cam.y + dy }); cam = { ...view }; }
    }
    const over = drag?.far ? undefined : hit(e);
    if (drag || over !== hoverKey) calm = false;
    hoverKey = over;
    canvas.style.cursor = drag?.far ? 'grabbing' : hoverKey || roomAt(e.offsetX, e.offsetY) ? 'pointer' : 'default';
  });
  canvas.addEventListener('pointerup', e => {
    const click = drag && !drag.far;
    if (drag?.far && spots?.[drag.room]) {
      spots = move(spots, drag.room, drag.dx, drag.dy);
      for (const room of rooms.values()) room.goal = spots[room.id] ?? room.goal;
      localStorage.setItem('spots', JSON.stringify(spots));
    }
    drag = undefined;
    if (!click) return;
    const key = hit(e);
    if (key) return onPick(key);
    const room = roomAt(e.offsetX, e.offsetY);
    if (room) { if (!fixed) steer(undefined, room.id); onRoom(room.id); }
  });
  canvas.addEventListener('pointercancel', () => (drag = undefined));
  canvas.addEventListener('pointerleave', () => (hoverKey = undefined));
  canvas.addEventListener('contextmenu', e => { const key = hit(e); if (key) return onMenu(key); const room = roomAt(e.offsetX, e.offsetY); if (room) onRoomMenu(room.id); });
  if (!fixed) canvas.addEventListener('wheel', e => {
    e.preventDefault();
    const now = view ?? cam;
    if (e.ctrlKey || e.metaKey) { // pinch, or Command and scroll
      const k = Math.max(0.15, Math.min(6, now.k * Math.exp(-e.deltaY * 0.01)));
      steer({ k, x: e.offsetX - ((e.offsetX - now.x) * k) / now.k, y: e.offsetY - ((e.offsetY - now.y) * k) / now.k });
    } else steer({ ...now, x: now.x - e.deltaX, y: now.y - e.deltaY });
  }, { passive: false });

  new ResizeObserver(() => {
    // Keep the middle of the view in the middle when the conversation panel opens or closes.
    const grew = canvas.clientWidth - w;
    if (w && cam.k) { cam.x += grew / 2; if (view) view = { ...view, x: view.x + grew / 2 }; }
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    canvas.width = w * devicePixelRatio;
    canvas.height = h * devicePixelRatio;
    calm = false; // resizing blanks the canvas
  }).observe(canvas);
  requestAnimationFrame(paint);

  return {
    update(state) {
      if (!state.loaded) return;
      if (state.openKey !== openKey) steer(undefined, state.openKey ? undefined : picked);
      ({ sessions, openKey } = state);
      const live = new Set(sessions.map(s => s.key));
      for (const key of actors.keys()) if (!live.has(key)) actors.delete(key);
      const ids = new Set(state.rooms.map(r => r.id));
      for (const room of rooms.values()) if (!ids.has(room.id)) { room.gone ??= clock; if (room.id === picked) steer(undefined); }
      const fresh = [];
      spots = layout(state.rooms.map(r => r.id), spots);
      state.rooms.forEach(({ id, name, tags }) => {
        const goal = spots[id];
        const room = rooms.get(id);
        if (room) { room.goal = goal; room.gone = undefined; return; }
        const made = { id, name, tags, goal, ...goal, color: colorOf(id, name), show: started };
        rooms.set(id, made);
        fresh.push(made);
      });
      // Rooms with someone in them are painted first.
      for (const { id, name, tags } of fresh.sort((a, b) => Boolean(crew(b).length) - Boolean(crew(a).length))) painters[turn++ % 2].postMessage({ id, name, tags });
      started = true;
    },
    focus(key) { focusKey = key; calm = false; },
    cover(height) { low = height; calm = false; },
    fit() { steer(undefined); },
    visit(id) { steer(undefined, id); },
    // A framed picture of a room and its robots. Without a name, nothing on it says which project it is, unless a room you designed does.
    postcard(id, named) {
      const { name, tags, art: { w: aw, h: ah } } = rooms.get(id);
      const { shapes } = build(id, name, tags, named ? name : '');
      const art = render(build(id, name, tags, named ? name : ''));
      const copy = { id, art, shapes, born: -BUILD * 2, bright: 1, now: new ImageData(aw, ah), flat: sheet(aw, ah), big: sheet(aw * SHARP, ah * SHARP) };
      const lit = crew(copy).map(s => ({ ...s, finished: true })); // as if everyone were in, with the lights on
      compose(copy, lit, Math.floor(last / FOLK_TICK_MS), clock, 0);
      const [edge, foot] = [36, 84];
      const card = sheet(copy.big.width + edge * 4, copy.big.height + edge * 3 + foot);
      const c = card.getContext('2d');
      c.fillStyle = '#fbf6e8'; c.fillRect(0, 0, card.width, card.height);
      c.fillStyle = '#37353d'; c.fillRect(edge, edge, card.width - edge * 2, copy.big.height + edge);
      c.drawImage(copy.big, edge * 2, edge * 1.5);
      c.fillStyle = INK; c.textBaseline = 'middle';
      c.font = '700 34px system-ui';
      if (named) c.fillText(short(name, 30), edge, card.height - foot / 2 - edge / 4);
      c.textAlign = 'right'; c.font = '600 26px system-ui';
      c.fillText('Claudeville', card.width - edge, card.height - foot / 2 - edge / 4);
      return card;
    },
    where: key => targets.findLast(r => r.key === key),
    rooms,
  };
}
