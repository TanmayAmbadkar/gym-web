// Gathers the demo pages and the packages they use into one folder that any web server can host.
//   node scripts/build-site.js [--without-atari]
// Without Atari, nothing under the GPL is included.
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

const atari = !process.argv.includes('--without-atari');
const out = 'dist';
rmSync(out, { recursive: true, force: true });
mkdirSync(out);

for (const file of readdirSync('site')) {
  if (file === 'atari.html' && !atari) continue;
  let text = readFileSync(join('site', file), 'utf8').replaceAll('../packages/', './packages/');
  if (!atari) text = text.replace(/\s*<li data-atari[\s\S]*?<\/li>/, '');
  writeFileSync(join(out, file), text);
}
for (const name of readdirSync('packages')) {
  if (name === 'gym-web-ale' && !atari) continue;
  for (const [part, as = part] of [
    ['src'],
    ['vendor'],
    ['licenses'],
    ['LICENSE', 'LICENSE.txt'], // with an ending, so web servers show them as text
    ['SOURCE.md'],
    ['native/raster.c', 'native/raster.c.txt'],
  ]) {
    const from = join('packages', name, part);
    if (existsSync(from)) cpSync(from, join(out, 'packages', name, as), { recursive: true });
  }
}
cpSync('LICENSE', join(out, 'LICENSE.txt'));
console.log(`Built ${out}/`);
