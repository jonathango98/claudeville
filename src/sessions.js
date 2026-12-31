import { execFile } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { promisify } from 'node:util';
import { THEMED } from './ui/rooms.js';
import { languageOf, tagsFor } from './ui/tags.js';

const run = promisify(execFile);
const described = new Map(); // room id -> what the window draws it from
export const IDLE_MIN = 10;
export const SLEEP_MIN = 30;
export const HOME = homedir();
export const NO_CLAUDE = 'Install Claude Code';

// What the Settings window holds. Anything missing or of the wrong type becomes its default.
export function cleanSettings(raw) {
  const text = key => (typeof raw?.[key] === 'string' ? raw[key].trim() : '');
  return {
    projects: isAbsolute(text('projects')) ? text('projects') : join(HOME, 'projects'),
    groups: text('groups'), moved: text('moved'), workFolder: text('workFolder'), workConfig: text('workConfig'),
    sleep: raw?.sleep === true, updates: raw?.updates === true,
  };
}

export const config = {};
export function configure({ projects, groups, moved, workFolder, workConfig }) {
  const work = Boolean(workFolder && workConfig);
  Object.assign(config, {
    projects,
    groups: groups.split(',').map(name => name.trim()), // folders whose subfolders each get a room
    moved: new Map(moved.split('\n').map(line => line.split('=').map(part => part.trim()))), // old name -> new place
    workFolder: work ? join(projects, workFolder, '/') : undefined,
    workConfig: work ? resolve(HOME, workConfig.replace(/^~\//, '')) : undefined,
  });
  described.clear(); // the same room names can now mean other folders
}

// The work account inside its folder, the personal one elsewhere.
export const inWork = dir => Boolean(config.workFolder) && `${dir}/`.startsWith(config.workFolder);
export function envFor(work) {
  const env = { ...process.env };
  if (config.workConfig) delete env.CLAUDE_CONFIG_DIR;
  if (work) env.CLAUDE_CONFIG_DIR = config.workConfig;
  return env;
}

const claude = (args, work) => run('claude', args, { env: envFor(work), cwd: HOME, timeout: 20_000, maxBuffer: 1 << 24 });

const accounts = () => (config.workConfig && existsSync(config.workConfig) ? [false, true] : [false]);
const own = new Set(); // processes started here to read limits, which Claude lists as sessions

export async function listSessions(previous) {
  let error;
  const lists = await Promise.all(accounts().map(async work => {
    try {
      const { stdout } = await claude(['agents', '--json', '--all'], work);
      return JSON.parse(stdout).filter(s => !own.has(s.pid)).map(s => ({ ...s, work, key: s.id ?? s.sessionId ?? String(s.pid) }));
    } catch (e) {
      error = e.code === 'ENOENT' ? NO_CLAUDE : `Could not list ${config.workConfig ? (work ? 'work ' : 'personal ') : ''}sessions: ${e.message}`;
      return previous.filter(s => s.work === work);
    }
  }));
  return { sessions: lists.flat(), error };
}

// Percent used of the 5-hour and 7-day limits, from the text `/usage` prints. That command uses no tokens.
export function parseLimits(text) {
  const used = label => { const m = text.match(new RegExp(`^Current ${label}: ([\\d.]+)% used`, 'm')); return m ? +m[1] : undefined; };
  return { day: used('session'), week: used('week \\(all models\\)') };
}

export const readLimits = () => Promise.all(accounts().map(async work => {
  const name = work ? 'Work' : config.workConfig ? 'Personal' : 'Claude';
  try {
    const running = claude(['-p', '/usage', '--no-session-persistence', '--strict-mcp-config', '--settings', '{"disableAllHooks":true}'], work);
    const { pid, stdin } = running.child;
    own.add(pid);
    stdin.end(); // or claude waits for input
    // A listing already under way can still name the process after it exits.
    try { return { name, ...parseLimits((await running).stdout) }; } finally { setTimeout(() => own.delete(pid), 60_000).unref(); }
  } catch (e) {
    console.error(e);
    return { name };
  }
}));

export const removeSession = s => claude(['rm', s.id], s.work);
export const stopSession = s => claude(['stop', s.id], s.work);

export async function listProcesses() {
  const { stdout } = await run('/bin/ps', ['-axww', '-o', 'pid=,ppid=,command='], { timeout: 20_000, maxBuffer: 1 << 26 });
  return stdout.split('\n').map(line => line.match(/^\s*(\d+)\s+(\d+)\s+(.*)$/)).filter(Boolean)
    .map(([, pid, ppid, command]) => ({ pid: +pid, ppid: +ppid, command }));
}

export const projectDir = s => s.cwd.replace(/\/\.claude\/worktrees\/.*$/, '');

// The project a folder belongs to: its place in the projects folder, or the folder itself when it lives elsewhere.
export function roomOf(dir) {
  const rel = relative(config.projects, dir);
  if (!rel) return '.';
  if (isAbsolute(rel) || rel.split(sep)[0] === '..') return dir;
  const [top, sub] = rel.split(sep);
  return sub && config.groups.includes(top) ? `${top}/${sub}` : config.moved.get(top) ?? top;
}

export const roomDir = id => resolve(config.projects, id);

// How many files a project has in each language. It stops early in a huge one, because this runs while the window waits.
const SKIP = /^(\..*|node_modules|dist|build|out|target|vendor|venv|env|__pycache__|install|log|Pods)$/;
export function languagesIn(dir, most = 2000) {
  const count = {};
  const folders = [[dir, 0]];
  for (let seen = 0; folders.length && seen < most;) {
    const [at, deep] = folders.shift();
    let entries = [];
    try { entries = readdirSync(at, { withFileTypes: true }); } catch { /* not readable: skip it */ }
    for (const entry of entries.slice(0, most - seen)) {
      const language = entry.isFile() && languageOf(entry.name);
      if (language) count[language] = (count[language] ?? 0) + 1;
      if (entry.isDirectory() && deep < 4 && !SKIP.test(entry.name)) folders.push([join(at, entry.name), deep + 1]);
    }
    seen += entries.length;
  }
  return count;
}

// One room for each project with a session: designed ones first, in their usual order, then the rest.
export function listRooms(sessions) {
  const used = new Set(sessions.map(s => roomOf(projectDir(s))).sort());
  return [...THEMED.filter(id => used.has(id)), ...[...used].filter(id => !THEMED.includes(id))].map(id => {
    if (!described.has(id)) {
      const dir = roomDir(id);
      let names = [];
      if (!THEMED.includes(id)) try { names = readdirSync(dir); } catch { /* deleted folder: the plain room will do */ }
      described.set(id, { id, name: basename(dir), tags: THEMED.includes(id) ? [] : tagsFor(names, languagesIn(dir)) });
    }
    return described.get(id);
  });
}

export function kind(s) {
  if (s.status === 'waiting' || s.state === 'blocked') return 'needs';
  if (s.status === 'busy' || s.state === 'working') return 'active';
  return 'waiting';
}

// How its robot acts. The house adds the short reactions: surprised, thinking.
export function moodOf(s, overdue, finished) {
  const k = kind(s);
  if (s.state === 'failed' && k === 'waiting') return 'destroyed';
  if (k === 'needs') return overdue ? 'angry' : s.state === 'blocked' && s.status !== 'waiting' ? 'confused' : k; // blocked: it asked you something
  return k === 'waiting' && finished && s.status ? 'celebrate' : k; // no status: asleep
}

// Claude runs commands in a shell, and starts its servers directly. Anything unrecognized counts as work.
const SHELL = /^(\S*\/)?(ba|z|da|fi|k)?sh\s/;
const SERVER = /mcp|lsp|language-?server/i;
const HELPER = /^caffeinate -i -t \d+$|^\/bin\/sh -c exec 3<&0; .* fsmonitor--daemon run$/;
const harmless = command => HELPER.test(command) || (!SHELL.test(command) && SERVER.test(command));

function attached(s, sessions, processes) {
  return processes.some(({ command }) => {
    // The agents screen can have any session open.
    if (/^(\S*\/)?claude agents\b(?!.* --json)/.test(command)) return true;
    const target = command.match(/^(?:\S*\/)?claude(?: -\S+)* attach (.+)$/)?.[1].trim().toLowerCase();
    if (!target) return false;
    const hit = x => Boolean(x.id && target.startsWith(x.id)) || Boolean(x.id?.startsWith(target)) || Boolean(x.name?.toLowerCase().includes(target));
    return hit(s) || !sessions.some(hit); // an unknown target could be this one
  });
}

// Whether a session can be stopped to free its memory without interrupting anything.
export function canSleep(s, { sessions, processes, quiet, now, openKey, stuck }) {
  if (!s.id || s.status !== 'idle' || s.state !== 'done' || s.key === openKey || stuck.has(s.key)) return false;
  const since = quiet.get(s.key)?.since;
  if (since === undefined || now - since < SLEEP_MIN * 60_000) return false;
  return processes.some(p => p.pid === s.pid)
    && processes.every(p => p.ppid !== s.pid || harmless(p.command))
    && !attached(s, sessions, processes);
}

// Mutates `quiet` (key -> { since, alerted, kind }) and returns sessions that just went overdue.
export function newlyOverdue(sessions, quiet, now, openKey) {
  const due = [];
  const live = new Set();
  for (const s of sessions) {
    // No status means its process has exited, so there is nothing left waiting.
    if (kind(s) === 'active' || !s.status || s.key === openKey) continue;
    live.add(s.key);
    // Going between idle and needing you means it ran in between, even if no refresh saw it.
    if (quiet.get(s.key)?.kind !== kind(s)) quiet.set(s.key, { since: now, alerted: false, kind: kind(s) });
    const q = quiet.get(s.key);
    if (!q.alerted && now - q.since >= IDLE_MIN * 60_000) {
      q.alerted = true;
      due.push(s);
    }
  }
  for (const key of quiet.keys()) if (!live.has(key)) quiet.delete(key);
  return due;
}

// Mutates `needing` (key -> when it began to need you) and returns sessions to alert you about now.
export function newlyNeeding(sessions, previous, needing, now, watching) {
  const needs = sessions.filter(s => kind(s) === 'needs');
  for (const key of needing.keys()) if (!needs.some(s => s.key === key)) needing.delete(key);
  const fresh = needs.filter(s => !needing.has(s.key));
  for (const s of fresh) needing.set(s.key, now);
  // A new session with no prompt open only waits for its first message.
  return fresh.filter(s => s.key !== watching && (s.waitingFor || previous.some(p => p.key === s.key)));
}

// The session that has needed you longest, or the next one after the one you went to last.
export function nextNeeding(sessions, needing, lastKey) {
  const all = sessions.filter(s => needing.has(s.key)).sort((a, b) => needing.get(a.key) - needing.get(b.key));
  return all[(all.findIndex(s => s.key === lastKey) + 1) % all.length];
}

// Mutates `marks` (key -> 'running' or 'finished'). A finished mark stays until the session is watched or runs again.
export function markFinished(sessions, marks, watching) {
  const live = new Set(sessions.map(s => s.key));
  for (const key of marks.keys()) if (!live.has(key)) marks.delete(key);
  for (const s of sessions) {
    if (kind(s) !== 'waiting') marks.set(s.key, 'running');
    else if (s.key === watching) marks.delete(s.key);
    else if (marks.has(s.key)) marks.set(s.key, 'finished');
  }
}

// What the window needs to know about a session.
export function view(s, overdue, finished) {
  const k = kind(s);
  const asleep = k === 'waiting' && !s.status;
  const status = s.state === 'failed' ? s.state : { active: 'working', needs: s.waitingFor ?? 'needs you', waiting: asleep ? 'asleep' : finished ? 'finished' : 'idle' }[k];
  const dir = projectDir(s);
  return {
    key: s.key,
    seed: s.sessionId ?? s.key,
    name: s.name?.trim() || 'untitled',
    project: basename(dir),
    room: roomOf(dir),
    kind: k,
    mood: moodOf(s, overdue, finished),
    status: overdue ? `${status} ${IDLE_MIN}m+` : status,
    overdue: Boolean(overdue),
    finished: Boolean(finished),
  };
}

configure(cleanSettings());
