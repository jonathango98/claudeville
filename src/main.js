import { execFile, execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { promisify } from 'node:util';
import { BrowserWindow, Menu, Notification, app, dialog, globalShortcut, ipcMain, shell } from 'electron';
import pty from 'node-pty';
import { HOME, IDLE_MIN, NO_CLAUDE, SLEEP_MIN, canSleep, cleanSettings, config, configure, envFor, inWork, kind, listProcesses, listRooms, listSessions, markFinished, newlyNeeding, newlyOverdue, nextNeeding, projectDir, readLimits, removeSession, roomDir, stopSession, view } from './sessions.js';
import { createMenubar } from './menubar.js';
import { showTab } from './tabs.js';

if (!app.requestSingleInstanceLock()) app.quit();

// Apps opened from Finder don't get the shell's PATH, so claude wouldn't be found.
if (app.isPackaged) {
  try {
    const out = execFileSync(process.env.SHELL || '/bin/zsh', ['-ilc', 'printf "__PATH__%s__PATH__" "$PATH"'], { encoding: 'utf8', timeout: 5000, stdio: ['ignore', 'pipe', 'ignore'] });
    process.env.PATH = out.split('__PATH__')[1] || process.env.PATH;
  } catch { /* the usual install folders below still apply */ }
  process.env.PATH += `:${HOME}/.local/bin:/opt/homebrew/bin:/usr/local/bin`;
}

let win;
let menubar;
let sessions = [];
let loaded = false;
let message = '';
let limits = [];
let panel = 'none'; // none | starting | open | ended
let openKey;
let lastKey; // the session you went to last, here or in its own tab
let term;
let size = { cols: 100, rows: 30 };
let quitting = false;
const quiet = new Map();
const needing = new Map();
const NEXT = 'Ctrl+Alt+J'; // works from any app
const stopping = new Map(); // key -> the stop in progress
const stuck = new Set(); // keys that failed to stop and haven't run since
// Kept on disk, so a restart doesn't forget what you haven't checked.
const MARKS = join(app.getPath('userData'), 'marks.json');
let marks = new Map();
try { marks = new Map(JSON.parse(readFileSync(MARKS, 'utf8'))); } catch { /* first run */ }
let saved;
function saveMarks() {
  const now = JSON.stringify([...marks]);
  if (now === saved) return;
  try { writeFileSync(MARKS, now); saved = now; } catch (e) { console.error(e); }
}

// Your choices from the Settings window.
const SETTINGS = join(app.getPath('userData'), 'settings.json');
let settings = cleanSettings();
try { settings = cleanSettings(JSON.parse(readFileSync(SETTINGS, 'utf8'))); } catch { /* none yet */ }
configure(settings);
async function saveSettings(next) {
  next = cleanSettings(next);
  try { writeFileSync(SETTINGS, JSON.stringify(next, null, 2)); } catch (e) { return say(`Could not save the settings: ${e.message}`); }
  configure(settings = next);
  await Promise.all([refreshing, reading]); // these began with the old accounts
  refresh();
  refreshLimits();
}
async function chooseFolder() {
  const { filePaths } = await dialog.showOpenDialog(win, { defaultPath: config.projects, properties: ['openDirectory', 'createDirectory'], buttonLabel: 'Choose' });
  return filePaths[0];
}

// Names you gave sessions here. Claude has no command to rename one, so it never sees them.
const NAMES = join(app.getPath('userData'), 'names.json');
let names = new Map();
try { names = new Map(JSON.parse(readFileSync(NAMES, 'utf8'))); } catch { /* none yet */ }
const nameOf = s => names.get(s.key) ?? view(s).name;
function rename(key, name) {
  if (!find(key)) return;
  if (name) names.set(key, name); else names.delete(key); // an empty name brings back Claude's
  try { writeFileSync(NAMES, JSON.stringify([...names])); } catch (e) { return say(`Could not save the name: ${e.message}`); }
  push();
}

const send = (channel, data) => { if (win && !win.isDestroyed()) win.webContents.send(channel, data); };
const find = key => sessions.find(s => s.key === key);

function push() {
  const views = sessions.map(s => ({ ...view(s, quiet.get(s.key)?.alerted, marks.get(s.key) === 'finished'), name: nameOf(s) }));
  menubar?.(views);
  send('state', { sessions: views, rooms: listRooms(sessions), loaded, message, limits, panel, openKey });
  app.dock?.setBadge(String(sessions.filter(s => kind(s) === 'needs').length || ''));
}

function say(text) {
  message = text;
  push();
}

let refreshing;
function refresh() {
  return (refreshing ??= listSessions(sessions).then(result => {
    const [previous, first] = [sessions, !loaded];
    sessions = result.sessions;
    loaded = true;
    if (result.error) message = result.error;
    else if (message === NO_CLAUDE) message = '';
    const watching = win?.isFocused() ? openKey : undefined;
    if (!result.error) { markFinished(sessions, marks, watching); saveMarks(); } // a failed listing misses sessions
    const due = newlyOverdue(sessions, quiet, Date.now(), watching);
    if (due.length) notify(`Quiet for ${IDLE_MIN}+ min`, due);
    const asking = newlyNeeding(sessions, previous, needing, Date.now(), watching);
    if (asking.length && !first) notify('Needs you', asking); // at launch, the house shows them
    push();
    for (const s of sessions) if (kind(s) !== 'waiting') stuck.delete(s.key);
    if (!result.error && settings.sleep) sleeping ??= sleepIdle().catch(e => console.error(e)).finally(() => (sleeping = undefined));
  }).finally(() => (refreshing = undefined)));
}

// Stops sessions idle for SLEEP_MIN to free their memory. Opening one wakes it.
let sleeping;
async function sleepIdle() {
  if (![...quiet.values()].some(q => Date.now() - q.since >= SLEEP_MIN * 60_000)) return;
  const ready = (s, list, processes) => canSleep(s, { sessions: list, processes, quiet, now: Date.now(), openKey, stuck });
  const processes = await listProcesses();
  for (const { key } of sessions.filter(s => ready(s, sessions, processes))) {
    const fresh = await listSessions([]);
    if (fresh.error) return;
    const now = await listProcesses();
    const s = fresh.sessions.find(x => x.key === key);
    if (!s || !ready(s, fresh.sessions, now)) continue;
    const stop = stopSession(s).catch(e => {
      stuck.add(key);
      say(`Could not sleep "${nameOf(s)}": ${String(e.stderr || e.stdout || e.message).trim()}`);
    });
    stopping.set(key, stop);
    await stop;
    stopping.delete(key);
  }
}

let reading;
function refreshLimits() {
  if (win.isVisible()) reading ??= readLimits().then(now => { limits = now; push(); }).finally(() => (reading = undefined));
}

function notify(title, due) {
  const n = new Notification({
    title,
    body: due.map(s => `${nameOf(s)} (${view(s).project})${s.waitingFor ? `: ${s.waitingFor}` : ''}`).join(', '),
  });
  n.on('click', () => goTo(due[0]));
  n.show();
}

// Runs claude in the panel, replacing whatever it showed. Ending an attached claude only
// closes the view; the session itself keeps running.
function runClaude(args, work, cwd) {
  endTerm();
  send('clear');
  const here = statSync(cwd, { throwIfNoEntry: false })?.isDirectory() ? cwd : HOME;
  const env = { ...envFor(work), TERM: 'xterm-256color', COLORTERM: 'truecolor', TERM_PROGRAM: 'Claudeville', LANG: process.env.LANG || 'en_US.UTF-8' };
  const mine = (term = pty.spawn('claude', args, { name: 'xterm-256color', ...size, cwd: here, env }));
  mine.onData(data => { if (term === mine) send('output', data); });
  return new Promise(done => mine.onExit(({ exitCode }) => {
    if (term !== mine) return done(undefined); // replaced or closed
    term = undefined;
    done(exitCode);
  }));
}

function endTerm() {
  const old = term;
  term = undefined;
  old?.kill();
}

function closePanel() {
  endTerm();
  panel = 'none';
  openKey = lastKey = undefined;
  push();
}

function open(key) {
  const s = find(key);
  if (!s) return;
  if (stopping.has(key)) return stopping.get(key).then(() => open(key)); // attaching mid-stop would be cut off
  if (marks.get(key) === 'finished') { marks.delete(key); saveMarks(); push(); }
  lastKey = key;
  if (!s.id) return showTab(s.pid).then(problem => { if (problem) { showWindow(); say(problem); } }, e => say(`Could not show its tab: ${e.message}`));
  if (openKey === key && panel === 'open') return;
  message = '';
  openKey = key;
  panel = 'open';
  push();
  finish(runClaude(['attach', s.id], s.work, projectDir(s)));
}

async function finish(running) {
  const code = await running;
  if (code === undefined) return;
  if (code === 0) closePanel();
  else { panel = 'ended'; say(`Claude exited with code ${code}`); } // keep its last output readable
  refresh();
}

// Opens a session from outside the window. One in another tab doesn't need the window.
function goTo(s) {
  if (!s || s.id) showWindow();
  if (s) open(s.key);
}
const openNext = () => goTo(nextNeeding(sessions, needing, lastKey));

// Starts in a room's project, or asks for a folder.
async function start(room) {
  if (room !== undefined) {
    if (!listRooms(sessions).some(r => r.id === room)) return;
    const dir = roomDir(room);
    if (!statSync(dir, { throwIfNoEntry: false })?.isDirectory()) return say(`${dir} is missing`);
    return startIn(dir);
  }
  const at = find(openKey);
  const picked = await dialog.showOpenDialog(win, { defaultPath: at ? projectDir(at) : config.projects, properties: ['openDirectory', 'createDirectory'], buttonLabel: 'Start' });
  const dir = picked.filePaths[0];
  if (!picked.canceled && dir) await startIn(dir);
}

async function startIn(dir) {
  const work = inWork(dir);
  await refresh();
  if (message === NO_CLAUDE) return;
  const before = new Set(sessions.map(s => s.key));
  message = '';
  openKey = undefined;
  panel = 'starting';
  push();
  const code = await runClaude(['--bg'], work, dir);
  if (code === undefined) return;
  if (code !== 0) { panel = 'ended'; return say(`Could not start a session in ${dir}`); }
  await refreshing;
  await refresh();
  if (panel !== 'starting') return;
  const made = sessions.find(s => s.id && s.work === work && !before.has(s.key));
  if (made) return open(made.key);
  closePanel();
  say('Started, but not listed yet');
}

async function remove(key) {
  const s = find(key);
  if (!s) return;
  if (!s.id) return say('Open in another tab. Close it there.');
  const { response } = await dialog.showMessageBox(win, { type: 'question', message: `End "${nameOf(s)}"?`, buttons: ['End session', 'Cancel'], defaultId: 0, cancelId: 1 });
  if (response !== 0) return;
  if (openKey === key) closePanel();
  try {
    await removeSession(s);
    message = '';
  } catch (e) {
    message = String(e.stderr || e.stdout || e.message).trim();
  }
  await refreshing;
  await refresh();
}

// ---- Updates ----

const run = promisify(execFile);
const SOURCE = join(import.meta.dirname, '../../../../../../..'); // the project folder, seen from inside dist/*/Claudeville.app

// Whether the source changed after this app was built.
function stale() {
  if (!existsSync(join(SOURCE, 'build.js'))) return false; // moved out of dist
  const built = statSync(join(import.meta.dirname, 'main.js')).mtimeMs;
  return ['', 'src', 'src/ui'].some(dir => readdirSync(join(SOURCE, dir))
    .some(f => /\.(c?js|json|css|html)$/.test(f) && statSync(join(SOURCE, dir, f)).mtimeMs > built));
}

async function updateClaude() {
  if (!settings.updates) return;
  const claude = async (...args) => (await run('claude', args, { cwd: HOME, env: envFor(false), timeout: 300_000 })).stdout.trim();
  const before = await claude('--version');
  await run('brew', ['upgrade', '--cask', 'claude-code@latest'], { timeout: 300_000 });
  const after = await claude('--version');
  if (after !== before) say(`Updated to ${after}`);
}

async function updateApp() {
  if (app.isPackaged) {
    if (!wanted && (panel !== 'none' || !stale())) return; // don't restart by itself under an open conversation
    if (!existsSync(join(SOURCE, 'build.js'))) return say('Move the app back to dist to update it');
    say('Updating');
    await run('node', ['build.js'], { cwd: SOURCE, timeout: 300_000 });
  } else if (!wanted) return;
  app.relaunch({ args: app.isPackaged ? ['--refreshed'] : process.argv.slice(1) });
  app.quit();
}

let updating;
let wanted = false; // Refresh was clicked, so restart even if nothing changed
function update() {
  const failed = what => e => say(`Could not update ${what}: ${String(e.stderr || e.message).trim().slice(0, 300)}`);
  return (updating ??= updateClaude().catch(failed('Claude')).then(updateApp).catch(failed('Claudeville'))
    .finally(() => { updating = undefined; wanted = false; }));
}

// Closing the window only hides it, so showing it again counts as opening the app.
function reopen() {
  if (win && !win.isVisible()) update();
  showWindow();
}

function showWindow() {
  if (!win) createWindow();
  win.show();
  win.focus();
}

function createWindow() {
  win = new BrowserWindow({
    width: 1500, height: 940, minWidth: 720, minHeight: 400,
    backgroundColor: '#37353d',
    titleBarStyle: 'hiddenInset',
    webPreferences: { preload: join(import.meta.dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', e => e.preventDefault());
  // Closing the window hides it, so idle alerts keep coming until the app quits.
  win.on('close', e => { if (!quitting) { e.preventDefault(); win.hide(); } });
  win.on('show', refreshLimits);
  win.on('focus', () => refresh());
  win.loadFile(join(import.meta.dirname, 'ui/index.html'));
}

const text = v => typeof v === 'string';
ipcMain.on('ready', () => { push(); refresh(); });
ipcMain.on('open', (_, key) => open(key));
ipcMain.on('start', (_, room) => start(room));
ipcMain.on('remove', (_, key) => remove(key));
ipcMain.on('rename', (_, key, name) => { if (text(name)) rename(key, name.trim().slice(0, 200)); });
ipcMain.on('settings', (_, next) => saveSettings(next));
ipcMain.handle('choose', chooseFolder);
ipcMain.on('close', () => closePanel());
ipcMain.on('dismiss', () => say(''));
ipcMain.on('input', (_, data) => { if (text(data)) term?.write(data); });
ipcMain.on('resize', (_, cols, rows) => {
  if (!(Number.isInteger(cols) && Number.isInteger(rows) && cols > 1 && rows > 1)) return;
  size = { cols, rows };
  term?.resize(cols, rows);
});
ipcMain.on('link', (_, url) => { if (text(url) && /^https?:\/\//i.test(url)) shell.openExternal(url); });
ipcMain.on('menu', (_, key) => {
  if (find(key)) Menu.buildFromTemplate([{ label: 'Open', click: () => open(key) }, { label: 'End session', click: () => remove(key) }]).popup({ window: win });
});

ipcMain.on('roomMenu', (_, room) => {
  if (!listRooms(sessions).some(r => r.id === room)) return;
  const postcard = named => () => send('postcard', { room, named });
  Menu.buildFromTemplate([{ label: 'Postcard', click: postcard(false) }, { label: 'Postcard with name', click: postcard(true) }]).popup({ window: win });
});
ipcMain.on('savePostcard', async (_, png) => {
  if (!(png instanceof Uint8Array)) return;
  const { filePath } = await dialog.showSaveDialog(win, { defaultPath: join(app.getPath('pictures'), 'postcard.png'), filters: [{ name: 'PNG', extensions: ['png'] }] });
  if (!filePath) return;
  try { writeFileSync(filePath, png); say(`Saved ${basename(filePath)}`); } catch (e) { say(`Could not save the postcard: ${e.message}`); }
});

app.on('second-instance', reopen);
app.on('activate', reopen);
app.on('before-quit', () => { quitting = true; endTerm(); });
app.whenReady().then(() => {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { role: 'appMenu', submenu: [
      { role: 'about' },
      { label: 'Refresh', click: () => { showWindow(); wanted = true; say('Updating'); update(); } },
      { type: 'separator' },
      { label: 'Settings…', accelerator: 'Cmd+,', click: () => { showWindow(); send('settings', settings); } },
      { type: 'separator' },
      { role: 'services' },
      { type: 'separator' },
      { role: 'hide' }, { role: 'hideOthers' }, { role: 'unhide' },
      { type: 'separator' },
      { role: 'quit' },
    ] },
    { label: 'Session', submenu: [{ label: 'New', accelerator: 'Cmd+N', click: () => { showWindow(); start(); } }, { label: 'Next', accelerator: NEXT, click: openNext }] },
    { role: 'editMenu' },
    { role: 'windowMenu' },
  ]));
  createWindow();
  menubar = createMenubar({ onPick: key => goTo(find(key)), onShow: reopen });
  if (!globalShortcut.register(NEXT, openNext)) console.error(`${NEXT} is taken by another app`); // the menu still works
  setInterval(() => { if (win.isFocused() || sessions.some(s => kind(s) === 'active')) refresh(); }, 4000); // a working session can need you any moment
  setInterval(() => { if (!win.isFocused()) refresh(); }, 15_000);
  refreshLimits();
  setInterval(refreshLimits, 5 * 60_000);
  if (!process.argv.includes('--refreshed')) update();
});
