import { FitAddon } from '../../node_modules/@xterm/addon-fit/lib/addon-fit.mjs';
import { WebLinksAddon } from '../../node_modules/@xterm/addon-web-links/lib/addon-web-links.mjs';
import { Terminal } from '../../node_modules/@xterm/xterm/lib/xterm.mjs';
import { createDemo } from './demo.js';
import { createHouse } from './house.js';
import { drawLimits } from './limits.js';

const $ = id => document.getElementById(id);
const { village } = window;

const term = new Terminal({
  fontFamily: 'Menlo, monospace', fontSize: 13, scrollback: 5000, cursorBlink: true,
  linkHandler: { activate: (_, url) => village.link(url) },
  theme: {
    background: '#1d2021', foreground: '#ebdbb2', cursor: '#fabd2f', selectionBackground: '#504945',
    black: '#282828', red: '#fb4934', green: '#b8bb26', yellow: '#fabd2f', blue: '#83a598', magenta: '#d3869b', cyan: '#8ec07c', white: '#d5c4a1',
    brightBlack: '#928374', brightRed: '#fb4934', brightGreen: '#b8bb26', brightYellow: '#fabd2f', brightBlue: '#83a598', brightMagenta: '#d3869b', brightCyan: '#8ec07c', brightWhite: '#fbf1c7',
  },
});
const fit = new FitAddon();
term.loadAddon(fit);
term.loadAddon(new WebLinksAddon((_, url) => village.link(url)));
term.open($('term'));
term.onData(village.input);
term.onBinary(village.input);
term.onResize(({ cols, rows }) => village.resize(cols, rows));
// Shift+Enter adds a line, sent the way Claude Code's own terminal setup sends it.
term.attachCustomKeyEventHandler(e => {
  if (e.key !== 'Enter' || !e.shiftKey) return true;
  if (e.type === 'keydown') { e.preventDefault(); village.input('\x1b\r'); }
  return false;
});
// Claude copies by asking the terminal to set the clipboard. Reading it back stays refused.
term.parser.registerOscHandler(52, data => {
  const body = data.slice(data.indexOf(';') + 1);
  if (body && body !== '?') {
    try { navigator.clipboard.writeText(new TextDecoder().decode(Uint8Array.from(atob(body), c => c.charCodeAt(0)))); } catch { /* not valid base64 */ }
  }
  return true;
});
new ResizeObserver(() => { if (!$('panel').hidden) fit.fit(); }).observe($('term'));

let zoomed; // the room filling the view
let demo; // the pretend house, while there are no sessions
const house = createHouse($('canvas'), {
  onPick: key => (demo ? demo.pick(key) : village.open(key)),
  onMenu: village.menu,
  onRoomMenu: village.roomMenu,
  onMove: moved => { $('fit').hidden = !moved; },
  onRoom: () => { if (state.panel !== 'none') village.close(); },
  onZoom: room => { zoomed = room; $('add').hidden = !room || Boolean(demo); },
});

$('new').onclick = () => village.start();
$('add').onclick = () => { house.visit(zoomed); village.start(zoomed); };
$('fit').onclick = house.fit;
$('close').onclick = village.close;
$('message').onclick = village.dismiss;

let state = { sessions: [], panel: 'none' };
$('remove').onclick = () => village.remove(state.openKey);

// ---- Settings ----

const popup = $('settings');
const { elements: fields } = popup.querySelector('form');
village.onSettings(saved => {
  if (popup.open) return;
  for (const [key, value] of Object.entries(saved)) fields[key][typeof value === 'boolean' ? 'checked' : 'value'] = value;
  check();
  popup.showModal();
});
function check() {
  const pairs = fields.moved.value.split('\n').filter(line => line.trim());
  fields.moved.setCustomValidity(pairs.every(line => /^[^=]*[^=\s][^=]*=[^=]*[^=\s][^=]*$/.test(line)) ? '' : 'Use old = new, one per line');
  fields.workFolder.required = Boolean(fields.workConfig.value.trim()); // a work account needs both
  fields.workConfig.required = Boolean(fields.workFolder.value.trim());
}
popup.oninput = check;
$('choose').onclick = async () => { fields.projects.value = await village.choose() ?? fields.projects.value; };
$('cancel').onclick = () => popup.close();
popup.querySelector('form').onsubmit = () => {
  const text = Object.fromEntries(['projects', 'groups', 'moved', 'workFolder', 'workConfig'].map(key => [key, fields[key].value]));
  village.saveSettings({ ...text, sleep: fields.sleep.checked, updates: fields.updates.checked });
};

// ---- Sessions ----

const rows = new Map();
const groups = new Map(); // room id -> its project's heading and sessions
function list(sessions, rooms) {
  for (const [key, li] of rows) if (!sessions.some(s => s.key === key)) { li.remove(); rows.delete(key); }
  for (const [id, li] of groups) if (!rooms.some(r => r.id === id)) { li.remove(); groups.delete(id); }
  rooms.toSorted((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id)).forEach((room, n) => {
    if (!groups.has(room.id)) {
      const li = document.createElement('li');
      li.append(Object.assign(document.createElement('h2'), { textContent: room.name }), document.createElement('ul'));
      groups.set(room.id, li);
    }
    const li = groups.get(room.id);
    place($('list'), li, n);
    fill(li.lastChild, sessions.filter(s => s.room === room.id), room.name);
  });
}

// Moves a row only when it is out of place, so it keeps its focus. While you rename one, none move.
function place(ul, li, n) {
  if (ul.children[n] !== li && !(renaming && li.isConnected)) ul.insertBefore(li, ul.children[n] ?? null);
}

// Enter or clicking elsewhere saves, Escape cancels, and an empty name restores the original.
let renaming = false;
function rename(key) {
  if (renaming) return;
  const button = rows.get(key).firstChild;
  const [name, , status] = button.children;
  const input = Object.assign(document.createElement('input'), { value: name.textContent, maxLength: 200, ariaLabel: 'Name' });
  input.style.left = `${name.offsetLeft - 7}px`;
  input.style.width = `${status.offsetLeft - name.offsetLeft - 3}px`;
  const before = input.value;
  const end = save => {
    if (!renaming) return;
    renaming = false; // first, because removing the field blurs it
    if (save && input.value.trim() !== before) village.rename(key, input.value);
    input.remove();
  };
  input.onblur = () => end(true);
  input.onkeydown = e => { if (!e.isComposing && ['Enter', 'Escape'].includes(e.key)) { end(e.key === 'Enter'); button.focus(); } };
  renaming = true;
  button.after(input);
  input.select();
}

function fill(ul, sessions, name) {
  sessions.forEach((s, n) => {
    if (!rows.has(s.key)) {
      const button = document.createElement('button');
      button.onclick = () => village.open(s.key);
      button.ondblclick = () => rename(s.key);
      button.onfocus = () => house.focus(s.key);
      button.onblur = () => house.focus();
      button.onmouseenter = () => house.focus(s.key);
      button.onmouseleave = () => house.focus();
      button.append(...['name', 'project', 'status'].map(part => Object.assign(document.createElement('span'), { className: part })));
      const li = document.createElement('li');
      li.append(button);
      rows.set(s.key, li);
    }
    const button = rows.get(s.key).firstChild;
    const texts = { ...s, project: s.project === name ? '' : s.project }; // the heading says it, except for a subfolder
    for (const part of button.children) if (part.textContent !== texts[part.className]) part.textContent = texts[part.className];
    button.dataset.kind = s.finished ? 'finished' : s.kind;
    place(ul, rows.get(s.key), n);
    button.toggleAttribute('aria-current', s.key === state.openKey);
  });
}

// Keeps the rooms and New bot above the list, whose height follows the window.
function cover() {
  const low = state.panel === 'none' ? 0 : $('list').offsetHeight;
  $('add').style.bottom = `${low + 18}px`;
  house.cover(low);
}
new ResizeObserver(cover).observe($('list'));

village.onPostcard(({ room, named }) => house.postcard(room, named).toBlob(async blob => village.savePostcard(new Uint8Array(await blob.arrayBuffer()))));
village.onClear(() => term.reset());
village.onOutput(data => term.write(data));
village.onState(next => {
  const changed = next.openKey !== state.openKey || next.panel !== state.panel;
  state = next;
  const empty = state.loaded && !state.sessions.length;
  if (empty) demo ??= createDemo({ house, root: $('land') });
  else if (demo) { demo.stop(); demo = undefined; }
  const n = kind => state.sessions.filter(s => s.kind === kind).length;
  $('counts').textContent = demo ? 'Demo' : state.loaded ? `${n('needs')} need you · ${n('active')} working · ${n('waiting')} idle` : '';
  $('empty').hidden = state.loaded;
  $('message').hidden = !state.message;
  $('message').textContent = state.message;
  drawLimits($('limits'), state.limits);
  $('panel').hidden = state.panel === 'none';
  const s = state.sessions.find(x => x.key === state.openKey);
  $('title').textContent = s?.name ?? (state.panel === 'starting' ? 'New session' : '');
  $('project').textContent = s?.project ?? '';
  $('remove').hidden = !s;
  list(state.sessions, state.rooms);
  $('list').classList.toggle('shown', state.panel !== 'none');
  cover();
  if (!demo) house.update(state);
  if (changed && state.panel !== 'none') { fit.fit(); if (!renaming) term.focus(); }
});
village.ready();
Object.assign(window, { house, term }); // for tests and the developer console
