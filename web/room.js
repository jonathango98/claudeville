import { createHouse } from './house.js';
import { lookInside, parseRepo } from './repo.js';
import { tagsFor } from './tags.js';

const $ = id => document.getElementById(id);
const nothing = () => {};
const house = createHouse($('canvas'), { onPick: nothing, onRoom: nothing, onMenu: nothing, onRoomMenu: nothing, onMove: nothing, onZoom: nothing, fixed: true });
house.update({ loaded: true, sessions: [], rooms: [] }); // so the first room arrives with a show

let shown;
async function show(text) {
  const repo = parseRepo(text);
  if (!repo) { $('status').textContent = 'Use a GitHub link, or owner/name.'; return; }
  const id = `${repo.owner}/${repo.name}`;
  $('build').disabled = true;
  $('status').textContent = 'Looking inside';
  try {
    const { names, languages } = await lookInside(repo);
    const tags = tagsFor(names, languages);
    shown = id;
    const session = { key: id, seed: id, name: 'Moving in', project: repo.name, room: id, kind: 'active', mood: 'active', status: 'working' };
    house.update({ loaded: true, sessions: [session], rooms: [{ id, name: repo.name, tags }] });
    history.replaceState(null, '', `?repo=${encodeURIComponent(id)}`);
    $('status').textContent = '';
    $('share').hidden = false;
  } catch (e) {
    $('status').textContent = e.message;
  }
  $('build').disabled = false;
}

$('form').onsubmit = e => { e.preventDefault(); show($('repo').value); };
$('save').onclick = () => {
  if (!house.rooms.get(shown)?.art) return;
  house.postcard(shown, true).toBlob(blob => {
    const url = URL.createObjectURL(blob);
    Object.assign(document.createElement('a'), { href: url, download: `${shown.split('/')[1]}-room.png` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  });
};
$('link').onclick = async () => {
  try { await navigator.clipboard.writeText(location.href); $('status').textContent = 'Link copied'; } catch { $('status').textContent = 'Copy the address from your browser’s bar.'; }
};

const asked = new URLSearchParams(location.search).get('repo');
if (asked) { $('repo').value = asked; show(asked); }
