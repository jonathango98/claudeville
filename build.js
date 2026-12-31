// Builds "dist/Claudeville-darwin-<arch>/Claudeville.app" for this Mac.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { packager } from '@electron/packager';
import { eachFolkRect, folkColors, folkFrame, folkTraits } from 'robofolks';
import { encodePng } from 'robofolks/png';

const tmp = mkdtempSync(join(tmpdir(), 'claudeville-'));

// The icon: one robot standing in a small room.
const N = 1024;
const data = new Uint8ClampedArray(N * N * 4);
const put = (x, y, hex) => data.set([1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)).concat(255), (y * N + x) * 4);
const [edge, radius] = [100, 185];
for (let y = edge; y < N - edge; y++) for (let x = edge; x < N - edge; x++) {
  const dx = Math.max(edge + radius - x, 0, x - (N - edge - radius));
  const dy = Math.max(edge + radius - y, 0, y - (N - edge - radius));
  if (dx * dx + dy * dy <= radius * radius) put(x, y, y > 660 ? '#b5683a' : '#c99a7c');
}
const traits = folkTraits('icon', { body: 'Orange', build: 'walker', head: 'box', eyes: 'wide', eyeColor: 'green', mouth: 'line', antenna: 'mast', ears: 'bolt', chest: 'lights' });
const frame = folkFrame({ ...traits, phase: 0 }, 'active', 20);
const S = 19;
eachFolkRect(frame, folkColors(traits, 'active', frame), (x, y, w, h, color) => {
  if (!color) return;
  for (let j = Math.round(y * S); j < (y + h) * S; j++) for (let i = x * S; i < (x + w) * S; i++) put(i + (N - 32 * S) / 2, j + 215, color);
});
const png = join(tmp, 'icon.png');
writeFileSync(png, await encodePng({ width: N, height: N, data }));
const set = join(tmp, 'icon.iconset');
mkdirSync(set);
for (const size of [16, 32, 128, 256, 512]) for (const x of [1, 2]) {
  execFileSync('sips', ['-z', size * x, size * x, png, '--out', join(set, `icon_${size}x${size}${x === 2 ? '@2x' : ''}.png`)].map(String), { stdio: 'ignore' });
}
execFileSync('iconutil', ['-c', 'icns', set, '-o', join(tmp, 'icon.icns')]);

const dist = join(import.meta.dirname, 'dist');
const [made] = await packager({
  dir: import.meta.dirname, out: join(dist, 'new'), overwrite: true, asar: false,
  name: 'Claudeville', appBundleId: 'local.claudeville', icon: join(tmp, 'icon.icns'),
  extendInfo: { NSAppleEventsUsageDescription: 'Shows the terminal tab a session runs in.' },
  ignore: [/^\/dist/, /^\/\.(old|claude|serena|github)/, /\.test\.js$/, /^\/(build|preview|web)\.js$/, /^\/(docs|web)$/, /^\/node_modules\/node-pty\/(prebuilds\/win32|third_party|deps|src)/],
});
// Signed for this Mac only: packaging changes the bundle, and macOS refuses to run it with a stale signature.
execFileSync('codesign', ['--force', '--deep', '--sign', '-', join(made, 'Claudeville.app')], { stdio: 'inherit' });
// Only a finished build replaces the old app.
const out = join(dist, basename(made));
rmSync(out, { recursive: true, force: true });
renameSync(made, out);
console.log(join(out, 'Claudeville.app'));
