// A pretend house for when there is no real one: robots work, one asks you something, and your answer sends it back to work.
// It drives the house with the same kind of state the app does. No Electron, so the website uses it too.
const ACTS = [
  { key: 'boss', room: 'star-game', tags: ['game'], name: 'Add a boss', asks: 'Boss music: calm or epic?', options: ['Calm', 'Epic'] },
  { key: 'parser', room: 'fast-parser', tags: ['rust'], name: 'Speed up the parser', asks: 'It is twice as fast now. Run the tests?', options: ['Run them', 'Skip'] },
  { key: 'gripper', room: 'egg-robot', tags: ['robot'], name: 'Tune the gripper', asks: 'It dropped the egg. Grip softer or slower?', options: ['Softer', 'Slower'] },
];
const [WORK, WRAP, REST] = [5000, 4500, 5000]; // how long the robot works before it asks, after you answer, and before the next one starts

const VIEW = {
  active: { kind: 'active', mood: 'active', status: 'working' },
  needs: { kind: 'needs', mood: 'needs', status: 'input needed' },
  done: { kind: 'waiting', mood: 'celebrate', status: 'finished', finished: true },
  asleep: { kind: 'waiting', mood: 'waiting', status: 'asleep' },
};

// `root` holds the question. `onState` hears every change, as { sessions, asking }.
export function createDemo({ house, root, onState = () => {} }) {
  const now = { boss: 'active', parser: 'active', gripper: 'asleep' };
  let timer;
  let turn = 0;
  let open;
  const box = Object.assign(document.createElement('section'), { className: 'ask', hidden: true, ariaLabel: 'Conversation' });
  root.append(box);

  function push() {
    const sessions = ACTS.map(({ key, room, name }) => ({ key, seed: key, name, project: room, room, ...VIEW[now[key]] }));
    house.update({ loaded: true, sessions, openKey: open, rooms: ACTS.map(({ room, tags }) => ({ id: room, name: room, tags })) });
    onState({ sessions, asking: ACTS.find(a => now[a.key] === 'needs')?.key });
  }
  const set = (key, state) => { now[key] = state; push(); };
  const later = (ms, next) => { clearTimeout(timer); timer = setTimeout(next, ms); };

  function start() {
    const { key } = ACTS[turn % ACTS.length];
    set(key, 'active');
    later(WORK, () => set(key, 'needs'));
  }
  function answer(key) {
    close();
    set(key, 'active');
    later(WRAP, () => { set(key, 'done'); turn++; later(REST, start); });
  }
  function close() {
    open = undefined;
    box.hidden = true;
    push();
  }
  // Opens a robot's conversation. Only the one asking has something to say.
  function pick(key) {
    const act = ACTS.find(a => a.key === key);
    if (!act || now[key] !== 'needs') return;
    open = key;
    const line = (tag, className, textContent) => Object.assign(document.createElement(tag), { className, textContent });
    const buttons = act.options.map(option => Object.assign(line('button', '', option), { type: 'button', onclick: () => answer(key) }));
    box.replaceChildren(line('p', 'who', act.name), line('p', 'says', act.asks), ...buttons);
    box.hidden = false;
    push();
    buttons[0].focus();
  }
  box.onkeydown = e => { if (e.key === 'Escape') close(); };

  start();
  return {
    pick,
    visit: room => pick(ACTS.find(a => a.room === room)?.key), // the robot of a room
    next: () => pick(ACTS.find(a => now[a.key] === 'needs')?.key),
    stop() { clearTimeout(timer); box.remove(); },
  };
}
