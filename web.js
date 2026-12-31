// Builds the website into dist/web: npm run web
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = import.meta.dirname;
const out = join(root, 'dist/web');
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
cpSync(join(root, 'web'), out, { recursive: true });
for (const file of ['demo.js', 'demo.css', 'iso.js', 'kit.js', 'painter.js', 'rooms.js', 'tags.js']) cpSync(join(root, 'src/ui', file), join(out, file));
cpSync(join(root, 'src/ui/mine.example.js'), join(out, 'mine.js')); // never your own rooms
cpSync(join(root, 'docs/screenshot.png'), join(out, 'house.png'));
cpSync(join(root, 'node_modules/robofolks/src'), join(out, 'robofolks'), { recursive: true });
cpSync(join(root, 'node_modules/robofolks/LICENSE'), join(out, 'robofolks/LICENSE'));
const from = '../../node_modules/robofolks/src/';
const house = readFileSync(join(root, 'src/ui/house.js'), 'utf8');
if (!house.includes(from)) throw new Error('house.js no longer loads robofolks the way this expects');
writeFileSync(join(out, 'house.js'), house.replace(from, './robofolks/'));
console.log(out);
