// Runs publint on every package: are the entry points, types and file lists right for npm?
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { publint } from 'publint';
import { formatMessage } from 'publint/utils';
import { readFileSync } from 'node:fs';

let problems = 0;
for (const name of readdirSync('packages')) {
  const pkgDir = join('packages', name);
  const { messages } = await publint({ pkgDir, level: 'warning' });
  const pkg = JSON.parse(readFileSync(join(pkgDir, 'package.json'), 'utf8'));
  problems += messages.length;
  console.log(messages.length ? '✗' : '✓', name);
  for (const m of messages) console.log('   ', formatMessage(m, pkg));
}
process.exitCode = problems ? 1 : 0;
