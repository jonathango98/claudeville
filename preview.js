// Draws rooms to a PNG without opening the app: npm run preview -- out.png <room id> [more ids]
import { writeFileSync } from 'node:fs';
import { encodePng } from 'robofolks/png';
import { render } from './src/ui/iso.js';
import { ROOM, THEMED, build } from './src/ui/rooms.js';

const [out, ...ids] = process.argv.slice(2);
if (!out?.endsWith('.png') || !ids.length) throw new Error('Usage: npm run preview -- out.png <room id> [more ids]');
const S = ids.length > 2 ? 2 : 4;
const cols = Math.ceil(Math.sqrt(ids.length));
const [width, height] = [ROOM.w * S * cols, ROOM.h * S * Math.ceil(ids.length / cols)];
const data = new Uint8ClampedArray(width * height * 4);
for (let q = 0; q < data.length; q += 4) data.set([55, 53, 61, 255], q);
ids.forEach((id, n) => {
  const art = render(build(id, id));
  const [x0, y0] = [(n % cols) * ROOM.w * S, Math.floor(n / cols) * ROOM.h * S];
  for (let y = 0; y < art.h * S; y++) for (let x = 0; x < art.w * S; x++) {
    const q = (Math.floor(y / S) * art.w + Math.floor(x / S)) * 4;
    if (art.lit[q + 3]) data.set(art.lit.subarray(q, q + 4), ((y + y0) * width + x + x0) * 4);
  }
  console.log(`${id}: ${THEMED.includes(id) ? 'designed' : 'generated'}, ${art.homes.length} of 10 robot spots`);
});
writeFileSync(out, await encodePng({ width, height, data }));
