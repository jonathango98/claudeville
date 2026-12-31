import { createDemo } from './demo.js';
import { createHouse } from './house.js';

const $ = id => document.getElementById(id);
let demo;
const nothing = () => {};
const house = createHouse($('canvas'), { onPick: key => demo.pick(key), onRoom: room => demo.visit(room), onMenu: nothing, onRoomMenu: nothing, onMove: nothing, onZoom: nothing, fixed: true });
demo = createDemo({
  house, root: $('stage'),
  onState({ sessions, asking }) {
    $('next').disabled = !asking;
    const hint = asking ? `${sessions.find(s => s.key === asking).project} needs you` : 'All working';
    if ($('hint').textContent !== hint) $('hint').textContent = hint;
  },
});
$('next').onclick = demo.next;
addEventListener('keydown', e => { if (e.ctrlKey && e.altKey && e.code === 'KeyJ') { e.preventDefault(); demo.next(); } });
