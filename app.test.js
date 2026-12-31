import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { IDLE_MIN, SLEEP_MIN, canSleep, HOME, cleanSettings, config, configure, envFor, inWork, kind, languagesIn, listRooms, markFinished, moodOf, newlyNeeding, newlyOverdue, nextNeeding, parseLimits, roomDir, roomOf, view } from './src/sessions.js';
import { tagsFor } from './src/ui/tags.js';
import { parseRepo } from './web/repo.js';
import { appOf } from './src/tabs.js';
import { rowsFor } from './src/ui/limits.js';
import { clearOf, middle, render, route } from './src/ui/iso.js';
import { ROOM, TAGS, THEMED, build, frame, layout, move, raise } from './src/ui/rooms.js';

const PROJECTS = config.projects;
const using = (t, settings) => { configure(cleanSettings(settings)); t.after(() => configure(cleanSettings())); };
const make = (key, extra) => ({ key, cwd: '/p/app', name: key, status: 'idle', ...extra });

test('kind and view map Claude states', () => {
  assert.equal(kind({ status: 'busy' }), 'active');
  assert.equal(kind({ status: 'waiting', state: 'working' }), 'needs');
  assert.equal(kind({ state: 'blocked', status: 'idle' }), 'needs');
  assert.equal(kind({ state: 'done' }), 'waiting');
  const v = view(make('a', { cwd: '/p/app/.claude/worktrees/x', name: ' ', status: 'waiting' }), true);
  assert.deepEqual([v.project, v.name, v.status], ['app', 'untitled', `needs you ${IDLE_MIN}m+`]);
});

test('the work folder uses the work account, everything else the personal one', t => {
  using(t, { workFolder: 'work', workConfig: '~/.claude-work' });
  assert.ok(inWork(`${PROJECTS}/work`));
  assert.ok(inWork(`${PROJECTS}/work/admin`));
  assert.ok(!inWork(`${PROJECTS}/work-notes`));
  process.env.CLAUDE_CONFIG_DIR = '/other';
  t.after(() => delete process.env.CLAUDE_CONFIG_DIR);
  assert.equal(envFor(false).CLAUDE_CONFIG_DIR, undefined);
  assert.equal(envFor(true).CLAUDE_CONFIG_DIR, `${HOME}/.claude-work`);
  configure(cleanSettings({ workFolder: 'work' })); // no account to use there
  assert.ok(!inWork(`${PROJECTS}/work`));
  assert.equal(envFor(false).CLAUDE_CONFIG_DIR, '/other');
});

test('broken settings fall back to the defaults', () => {
  const defaults = cleanSettings();
  assert.equal(defaults.projects, `${HOME}/projects`);
  assert.deepEqual([defaults.sleep, defaults.updates], [false, false]);
  for (const bad of [null, 5, [], { projects: 'relative', groups: 7, moved: null, sleep: 'yes' }]) assert.deepEqual(cleanSettings(bad), defaults);
});

test('idle alert fires once per quiet stretch, never for the watched or an exited session', () => {
  const quiet = new Map();
  const a = make('a');
  const all = [a, make('open'), make('dead', { status: undefined, state: 'done' })];
  const at = (m, list = all) => newlyOverdue(list, quiet, m * 60_000, 'open').map(s => s.key);
  assert.deepEqual(at(0), []);
  assert.deepEqual(at(IDLE_MIN), ['a']);
  assert.deepEqual(at(IDLE_MIN + 5), []);
  assert.deepEqual(at(20, [{ ...a, status: 'busy' }]), []);
  assert.deepEqual(at(21), []);
  assert.deepEqual(at(21 + IDLE_MIN), ['a']);
});

test('a session that starts to need you alerts at once, one time', () => {
  const needing = new Map();
  let before = [];
  const at = (list, watching) => {
    const due = newlyNeeding(list, before, needing, 0, watching).map(s => s.key);
    before = list;
    return due;
  };
  const busy = make('a', { status: 'busy' });
  const asks = make('a', { status: 'waiting', waitingFor: 'permission prompt' });
  assert.deepEqual(at([busy]), []);
  assert.deepEqual(at([asks]), ['a']);
  assert.deepEqual(at([asks]), []);
  at([busy]);
  assert.deepEqual(at([make('a', { state: 'blocked' })]), ['a'], 'blocked with no prompt open');
  at([busy]);
  assert.deepEqual(at([asks], 'a'), [], 'you are watching');
  assert.deepEqual(at([asks]), [], 'and saw it before you left');
  assert.deepEqual(at([asks, make('new', { state: 'blocked' })]), [], 'waits for its first message');
  assert.deepEqual(at([asks, make('late', { status: 'waiting', waitingFor: 'input needed' })]), ['late'], 'asked before it was first seen');
  assert.equal(view(asks).status, 'permission prompt');
});

test('next goes from the longest wait to the shortest, then around again', () => {
  const all = ['c', 'a', 'b'].map(key => make(key, { id: key }));
  const needing = new Map([['a', 1], ['b', 2], ['c', 3]]);
  const from = (lastKey, list = all) => nextNeeding(list, needing, lastKey)?.key;
  assert.deepEqual([undefined, 'a', 'b', 'c', 'other'].map(key => from(key)), ['a', 'b', 'c', 'a', 'a']);
  assert.equal(from(undefined, [make('idle')]), undefined);
});

test('a session belongs to the app its terminal runs in', () => {
  const at = commands => appOf(9, [{ pid: 9, ppid: 8, command: 'claude' }, { pid: 8, ppid: 7, command: '-zsh' }, ...commands.map((command, i) => ({ pid: 7 - i, ppid: 6 - i, command }))]);
  assert.equal(at(['login -pf me', '/System/Applications/Utilities/Terminal.app/Contents/MacOS/Terminal']), '/System/Applications/Utilities/Terminal.app');
  const code = '/Applications/Visual Studio Code.app';
  assert.equal(at([`${code}/Contents/Frameworks/Code Helper.app/Contents/MacOS/Code Helper --type=utility`, `${code}/Contents/MacOS/Code`]), code);
  assert.equal(at(['tmux new']), undefined);
});

test('only a session that is surely idle goes to sleep', () => {
  const id = 'aaaaaaaa';
  const s = make(id, { id, pid: 10, state: 'done', name: 'Fix the login' });
  const other = make('bbbbbbbb', { id: 'bbbbbbbb', name: 'Other' });
  const shell = '/bin/zsh -c source /Users/me/.claude/shell-snapshots/snapshot-zsh-x.sh && eval ';
  const base = [
    { pid: 10, ppid: 1, command: 'claude bg-spare --bg-spare /tmp/x.sock' },
    { pid: 11, ppid: 10, command: '/Users/me/.local/bin/codebase-memory-mcp' },
    { pid: 12, ppid: 10, command: '/Users/me/bin/python /Users/me/bin/serena start-mcp-server --context claude-code' },
    { pid: 13, ppid: 12, command: 'node /Users/me/typescript-language-server --stdio' },
    { pid: 14, ppid: 10, command: 'npm exec mcp-video-analyzer@latest' },
    { pid: 15, ppid: 14, command: 'sh -c mcp-video-analyzer' },
    { pid: 16, ppid: 10, command: 'caffeinate -i -t 300' },
    { pid: 17, ppid: 10, command: '/bin/sh -c exec 3<&0; "$@" & watcher=$!; wait $watcher sh /usr/bin/git -c core.fsmonitor= fsmonitor--daemon run' },
    { pid: 18, ppid: 1, command: 'claude agents --json --all' },
  ];
  const at = (extra, { min = SLEEP_MIN, ps = [], ...opts } = {}) => {
    const me = { ...s, ...extra };
    return canSleep(me, { sessions: [me, other], processes: [...base, ...ps.map(([ppid, command], i) => ({ pid: 90 + i, ppid, command }))], quiet: new Map([[id, { since: 0 }]]), now: min * 60_000, stuck: new Set(), ...opts });
  };
  assert.equal(at(), true); // past the limit, with only servers and helpers running
  assert.equal(at({}, { min: SLEEP_MIN - 1 }), false);
  assert.equal(at({}, { quiet: new Map() }), false);
  assert.equal(at({ status: 'busy' }), false);
  assert.equal(at({ status: 'waiting' }), false);
  assert.equal(at({ state: 'blocked' }), false);
  assert.equal(at({ state: 'working' }), false);
  assert.equal(at({ id: undefined }), false);
  assert.equal(at({ status: undefined, pid: undefined }), false); // already asleep
  assert.equal(at({}, { openKey: id }), false);
  assert.equal(at({}, { openKey: other.key }), true);
  assert.equal(at({}, { stuck: new Set([id]) }), false);
  for (const target of [id, 'login', 'Fix the login', 'unknown name']) assert.equal(at({}, { ps: [[1, `claude attach ${target}`]] }), false, target);
  assert.equal(at({}, { ps: [[1, '/opt/homebrew/bin/claude attach bbbbbbbb']] }), true);
  assert.equal(at({}, { ps: [[1, 'claude agents']] }), false);
  for (const command of [`${shell}'npm run dev'`, `${shell}'node mcp-server.js'`, 'node server.js']) assert.equal(at({}, { ps: [[10, command]] }), false, command);
  assert.equal(at({}, { ps: [[20, `${shell}'npm run dev'`]] }), true); // another session's work
  assert.equal(at({ pid: 99 }), false); // its process can't be found
});

test('idle time starts over after activity', () => {
  const quiet = new Map();
  const s = make('a', { id: 'a', pid: 1, state: 'done' });
  const at = (m, extra) => {
    const me = { ...s, ...extra };
    newlyOverdue([me], quiet, m * 60_000);
    return canSleep(me, { sessions: [me], processes: [{ pid: 1, ppid: 0, command: 'claude' }], quiet, now: m * 60_000, stuck: new Set() });
  };
  assert.equal(at(0), false);
  assert.equal(at(SLEEP_MIN - 1, { status: 'busy' }), false);
  assert.equal(at(SLEEP_MIN), false);
  assert.equal(at(SLEEP_MIN * 2 - 1), false);
  assert.equal(at(SLEEP_MIN * 2), true);
  assert.equal(at(SLEEP_MIN * 3, { status: 'waiting' }), false);
  assert.equal(at(SLEEP_MIN * 3 + 1), false); // answered between two refreshes
});

test('a stopped session shows as asleep', () => {
  const at = extra => view(make('a', { status: undefined, ...extra }), false, true).status;
  assert.equal(at({ state: 'done' }), 'asleep');
  assert.equal(at({ state: 'stopped' }), 'asleep');
  assert.equal(at({ state: 'failed' }), 'failed');
});

test('a robot acts out what its session is doing', () => {
  const at = (extra, ...marks) => moodOf(make('a', extra), ...marks);
  assert.equal(at({ status: 'busy' }), 'active');
  assert.equal(at({}), 'waiting');
  assert.equal(at({}, false, true), 'celebrate');
  assert.equal(at({ status: undefined }, false, true), 'waiting', 'asleep');
  assert.equal(at({ status: 'waiting' }), 'needs');
  assert.equal(at({ status: 'waiting', state: 'blocked' }), 'needs');
  assert.equal(at({ state: 'blocked' }), 'confused');
  assert.equal(at({ state: 'blocked' }, true), 'angry');
  assert.equal(at({ state: 'failed' }, false, true), 'destroyed');
  assert.equal(at({ state: 'failed', status: 'busy' }), 'active', 'running again');
});

test('a finished session stays marked until it is watched or runs again', () => {
  const marks = new Map();
  const at = (status, watching) => { markFinished([make('a', { status })], marks, watching); return marks.get('a'); };
  assert.equal(at('idle'), undefined); // was never seen running
  assert.equal(at('busy'), 'running');
  assert.equal(at('idle'), 'finished');
  assert.equal(at('idle'), 'finished');
  assert.equal(at('idle', 'a'), undefined);
  at('busy');
  assert.equal(at('idle', 'a'), undefined); // you were watching
  at('busy'); at('idle');
  assert.equal(at('busy'), 'running');
  markFinished([], marks);
  assert.equal(marks.size, 0);
  assert.equal(view(make('a'), false, true).status, 'finished');
});

test('limits come from /usage, and the 7-day one shows only past half', () => {
  const at = (day, week) => rowsFor([{ name: 'Work', ...parseLimits(`Intro\n\nCurrent session: ${day}% used · resets 1am\nCurrent week (all models): ${week}% used · day 2\nCurrent week (Fable): 99% used`) }]).map(r => [r.span, r.used]);
  assert.deepEqual(at(68, 11), [['5H', 68]]);
  assert.deepEqual(at(0, 50), [['5H', 0]]);
  assert.deepEqual(at(100, 51), [['5H', 100], ['7D', 51]]);
  assert.deepEqual(rowsFor([{ name: 'Work', ...parseLimits('Not logged in') }]), [{ name: 'Work', span: '5H', used: undefined }]);
});

test('folders map to the project room they belong to', t => {
  using(t, { groups: 'clients, games' });
  const at = dir => roomOf(PROJECTS + dir);
  assert.equal(at(''), '.');
  for (const top of ['clients', 'games']) {
    assert.equal(at(`/${top}`), top);
    assert.equal(at(`/${top}/stats/data`), `${top}/stats`);
  }
  assert.equal(at('/archived/waldo'), 'archived');
  assert.equal(at('-old/x'), `${PROJECTS}-old/x`);
  assert.equal(roomOf('/tmp/thing'), '/tmp/thing');
  for (const id of ['.', 'archived', '/tmp/thing']) assert.equal(roomOf(roomDir(id)), id);
});

test('rooms follow the projects folder you choose', t => {
  using(t, { projects: '/code' });
  assert.equal(roomOf('/code/app/src'), 'app');
  assert.equal(roomDir('app'), '/code/app');
  assert.equal(roomOf(`${PROJECTS}/app`), `${PROJECTS}/app`);
});

test('only projects with a session get a room, one each, furnished by content', () => {
  const rooms = listRooms([make('a', { cwd: '/p/app' }), make('b', { cwd: '/p/app/.claude/worktrees/x' }), make('c', { cwd: PROJECTS })]);
  assert.deepEqual(rooms, [{ id: '.', name: 'projects', tags: [] }, { id: '/p/app', name: 'app', tags: [] }]);
  assert.deepEqual(listRooms([]), []);
  assert.deepEqual(tagsFor(['package.json', 'src']), ['web']);
  assert.deepEqual(tagsFor(['clip.mp4', 'data']), ['video', 'data']);
  assert.deepEqual(['Cargo.toml', 'Dockerfile', 'project.godot', 'pyproject.toml', 'ios', 'README.md'].map(name => tagsFor([name])), [['rust'], ['docker'], ['game'], ['python'], ['phone'], []]);
});

test('languages decide the main piece, unless the names say what the project is', () => {
  assert.deepEqual(tagsFor(['README.md'], { GDScript: 86, 'C#': 8 }), ['game']);
  assert.deepEqual(tagsFor(['Dockerfile', 'go.mod'], { Go: 85, JavaScript: 12, C: 2 }), ['go', 'web', 'docker']);
  assert.deepEqual(tagsFor(['robot.urdf'], { Python: 1 }), ['robot', 'python']);
  assert.deepEqual(tagsFor(['pom.xml']), ['java']);
});

test('languages are counted in subfolders, but not in what was installed or built', t => {
  const dir = mkdtempSync(join(tmpdir(), 'languages-'));
  t.after(() => rmSync(dir, { recursive: true }));
  for (const at of ['src/deep', 'node_modules/x', '.git']) mkdirSync(join(dir, at), { recursive: true });
  for (const file of ['a.rs', 'src/deep/b.RS', 'src/c.py', 'src/notes', 'node_modules/x/d.js', '.git/e.rb']) writeFileSync(join(dir, file), '');
  assert.deepEqual(languagesIn(dir), { Rust: 2, Python: 1 });
  assert.ok(Object.values(languagesIn(dir, 1)).length <= 1);
  assert.deepEqual(languagesIn(join(dir, 'missing')), {});
});

test('a repo can be a link or owner/name', () => {
  for (const text of ['a-b/c.d', ' https://github.com/a-b/c.d ', 'github.com/a-b/c.d.git', 'https://www.github.com/a-b/c.d/tree/main?x#y']) assert.deepEqual(parseRepo(text), { owner: 'a-b', name: 'c.d' }, text);
  for (const text of ['', 'name', 'https://gitlab.com/a/b', 'a/..', 'a/b c', '../x/y']) assert.equal(parseRepo(text), undefined, text);
});

test('every room fits its frame and has reachable places for ten robots', () => {
  for (const [id, tags] of [...THEMED.map(id => [id, []]), ...TAGS.map(tag => [`new-${tag}`, [tag]]), ['plain', []]]) {
    const art = render(build(id, id, tags));
    assert.deepEqual([art.w, art.h, art.ox, art.oy], [ROOM.w, ROOM.h, ROOM.ox, ROOM.oy], id);
    assert.equal(art.homes.length, 10, id);
    if (!THEMED.includes(id)) assert.ok(art.uses.length, `${id} has something to use`);
    for (const use of art.uses) {
      assert.ok(use.cell === art.homes[0] || route(art, art.homes[0], use.cell).at(-1) === use.cell, `${id} ${use.kind}`);
      assert.ok(Math.hypot(...middle(art.cols, use.cell).map((v, k) => v - use.at[k])) <= 32, `${id} ${use.kind} is a step away`);
    }
    for (const home of art.homes) {
      const path = route(art, art.homes[0], home);
      assert.ok(home === art.homes[0] || path.at(-1) === home, `${id} ${home}`);
      const [x, y] = middle(art.cols, home);
      assert.ok(x > 0 && y > 0 && x < art.X && y < art.Y);
    }
  }
});

test('furniture does not run through other furniture', () => {
  const fresh = [0, 1, 2, 3].flatMap(n => TAGS.map(tag => [`${tag}${n}`, [tag]])); // enough names for both ways a new room is laid out
  for (const [id, tags] of [...THEMED.map(id => [id, []]), ...fresh]) {
    const { shapes } = build(id, id, tags);
    for (const a of shapes) for (const b of shapes) {
      if (a.obj >= b.obj) continue;
      const deep = Math.min(...['x', 'y', 'z'].map(k => Math.min(a[`${k}1`], b[`${k}1`]) - Math.max(a[`${k}0`], b[`${k}0`])));
      assert.ok(deep <= 2, `${id}: piece ${a.obj} is ${deep.toFixed(1)} into piece ${b.obj}`); // things may sink 2 into what they rest on
    }
  }
});

test('a robot walks around the others, and waits when there is no free way', () => {
  const [cols, rows] = [25, 25];
  const room = { cols, rows, walkable: new Set(Array.from({ length: cols * rows }, (_, n) => n)) };
  const [from, to] = [12 * cols + 1, 12 * cols + 23];
  const apart = (path, spots) => Math.min(...path.flatMap(n => spots.map(m => Math.hypot(...middle(cols, n).map((v, i) => v - middle(cols, m)[i])))));
  const still = { at: middle(cols, 12 * cols + 12), path: [] };
  const around = route(room, from, to, clearOf(cols, [still]));
  assert.equal(around.at(-1), to);
  assert.ok(apart(around, [12 * cols + 12]) >= 24);
  const crossing = Array.from({ length: 24 }, (_, r) => (r + 1) * cols + 12);
  assert.deepEqual(route(room, from, to, clearOf(cols, [{ at: middle(cols, 12), path: crossing }])), []);
});

test('a new room has a desk to work at and a sofa to rest on, and a desk in use lights up', () => {
  const { uses } = render(build('new', 'new', ['web']));
  const at = kind => uses.find(u => u.kind === kind);
  assert.deepEqual([at('chair').plan, at('sofa').plan, at('bookcase').plan], ['work', 'rest', 'rest']);
  assert.ok(at('chair').lift > 0 && at('chair').lit.length > 0);
  assert.equal(at('desk'), undefined, 'its chair is in front of it');
  assert.ok(!render(build('new', 'new', ['video'])).uses.some(u => u.kind === 'stool'), 'a laptop is on the stool');
});

test('a robot keeps clear of the seat another is on or heading for', () => {
  const free = clearOf(25, [{ at: middle(25, 0), path: [], use: { at: middle(25, 312), cell: 312 } }]);
  assert.deepEqual([free(312), free(315), free(320)], [false, false, true]);
});

// Six-sided rooms are clear of each other when side by side, or a row apart and half a room over.
function assertApart(spots) {
  for (const p of spots) for (const q of spots) if (p !== q) {
    const [dx, dy] = [Math.abs(p.x - q.x), Math.abs(p.y - q.y)];
    assert.ok(dx >= 335.9 || dy >= 295.9 - dx / 2, `${dx} ${dy}`);
  }
}

test('sessions from before a project moved show up in its new room', t => {
  using(t, { groups: 'trips', moved: 'reel = trips/reel\n\nold=new' });
  assert.equal(roomOf(`${PROJECTS}/constructor`), 'constructor');
  for (const [old, now] of [['reel', 'trips/reel'], ['old', 'new']]) for (const id of [old, now]) assert.equal(roomOf(`${PROJECTS}/${id}`), now);
});

test('rooms stay put when others open and close', () => {
  const pool = [...THEMED, 'a', 'b', 'c', 'd', 'work/x', 'work/y', 'games/x', 'games/y'];
  let seed = 7;
  const random = n => (seed = (seed * 16807) % 2147483647) % n;
  let open = pool.slice(0, 4);
  let spots = layout(open);
  for (let i = 0; i < 3000; i++) {
    const id = pool[random(pool.length)];
    const closing = open.includes(id);
    if (closing && open.length === 1) continue;
    open = pool.filter(x => (x === id ? !closing : open.includes(x)));
    const next = layout(open, spots);
    assert.deepEqual(Object.keys(next).sort(), open.toSorted());
    const moved = open.filter(x => spots[x] && (spots[x].x !== next[x].x || spots[x].y !== next[x].y));
    assert.deepEqual(moved, []);
    assertApart(Object.values(next));
    spots = next;
  }
});

test('a dropped room lands in the nearest free place, and no other room moves', () => {
  const spots = layout(['a', 'b', 'c', 'work/x', 'work/y']);
  const away = move(spots, 'a', -2000, 50);
  assert.deepEqual({ ...away, a: spots.a }, spots);
  const [col, row] = [(away.a.x - spots.b.x) / 168, (away.a.y - spots.b.y) / 212];
  assert.ok(Number.isInteger(col) && Number.isInteger(row) && (col + row) % 2 === 0, 'in a default place');
  assert.ok(Math.hypot(away.a.x - spots.a.x + 2000, away.a.y - spots.a.y - 50) < 200);
  assert.deepEqual(move(away, 'a', 1990, -40), spots); // and back again
  const y = spots['work/y'];
  assert.deepEqual(move(spots, 'a', y.x + 330 - spots.a.x, y.y + 9 - spots.a.y).a, { x: y.x + 336, y: y.y }, 'right beside another room');
  const onto = move(spots, 'a', spots.b.x - spots.a.x, spots.b.y - spots.a.y);
  assertApart(Object.values(onto));
  assert.ok(Math.hypot(onto.a.x - spots.b.x, onto.a.y - spots.b.y) < 400);
  const one = move(spots, 'work/x', -2000, 0);
  assert.deepEqual({ ...one, 'work/x': spots['work/x'] }, spots, 'its folder stays');
  assert.deepEqual(layout(Object.keys(onto), onto), onto);
});

test('rooms never overlap, and the camera shows them all', () => {
  const lists = [['a'], ['a', 'b'], THEMED, [...THEMED, 'archived', 'x'], ['work', 'work/x', 'work/y']];
  for (const ids of lists) for (const [w, h] of [[1500, 940], [600, 560]]) {
    const spots = Object.values(layout(ids));
    assert.equal(spots.length, ids.length);
    assertApart(spots);
    const cam = frame(spots, w, h, 52);
    for (const p of spots) {
      assert.ok(cam.x + p.x * cam.k >= 0 && cam.x + (p.x + ROOM.w) * cam.k <= w);
      assert.ok(cam.y + p.y * cam.k >= 52 && cam.y + (p.y + ROOM.h) * cam.k <= h);
    }
  }
});

test('rooms saved wall to wall move apart, and only as many as needed', () => {
  const old = { a: { x: 0, y: 0 }, 'work/x': { x: 2000, y: 0 }, 'work/y': { x: 2312, y: 0 }, 'work/z': { x: 2156, y: 183 } };
  const spots = layout(Object.keys(old), old);
  assertApart(Object.values(spots));
  for (const id of ['a', 'work/x']) assert.deepEqual(spots[id], old[id]);
  for (const id of ['work/y', 'work/z']) assert.notDeepEqual(spots[id], old[id]);
  assert.deepEqual(layout(Object.keys(old), spots), spots);
});

test('a speech bubble near the top edge always clears the name under it', () => {
  for (let y = -60; y < 60; y += 0.0137) {
    const n = { x: 0, y: Math.round(y), w: 50, h: 24 };
    // Fails rather than hangs if the bubble is still in the way after moving.
    let looks = 0;
    const name = { x: 0, w: 50, h: 20, get y() { if (++looks > 20) throw new Error(`stuck at ${y}`); return y; } };
    raise(n, [name]);
    assert.ok(n.y + n.h + 3 <= y);
  }
});
