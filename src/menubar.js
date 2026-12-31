import { Menu, Tray, nativeImage } from 'electron';

const ROBOT = [
  '....#....',
  '.#######.',
  '.#..#..#.',
  '##..#..##',
  '##.....##',
  '.#######.',
  '..#...#..',
  '.##...##.',
];
const S = 4; // pixels per square, drawn at half size on a Retina screen
function icon() {
  const [w, h] = [ROBOT[0].length * S, ROBOT.length * S];
  const data = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (ROBOT[Math.floor(y / S)][Math.floor(x / S)] === '#') data[(y * w + x) * 4 + 3] = 255;
  const image = nativeImage.createFromBitmap(data, { width: w, height: h, scaleFactor: 2 });
  image.setTemplateImage(true); // macOS colors it to suit the menu bar
  return image;
}

const ORDER = ['needs', 'active', 'waiting'];
// The menu's sessions: the ones that need you first.
const inOrder = sessions => sessions.toSorted((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));

// A robot in the menu bar with the number of sessions that need you. Its menu opens any session.
export function createMenubar({ onPick, onShow }) {
  const tray = new Tray(icon());
  let shown;
  return sessions => {
    const items = inOrder(sessions).map(({ key, name, status }) => ({ key, label: `${name.length > 40 ? `${name.slice(0, 39)}…` : name}: ${status}` }));
    const count = sessions.filter(s => s.kind === 'needs').length;
    const now = JSON.stringify([items, count]);
    if (now === shown) return;
    shown = now;
    tray.setTitle(count ? ` ${count}` : '');
    tray.setToolTip(`${count} need you`);
    tray.setContextMenu(Menu.buildFromTemplate([
      ...(items.length ? items.map(({ key, label }) => ({ label, click: () => onPick(key) })) : [{ label: 'No sessions', enabled: false }]),
      { type: 'separator' },
      { label: 'Open Claudeville', click: onShow },
    ]));
  };
}
