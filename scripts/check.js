import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

for (const root of ['src', 'test', 'scripts']) {
  for (const entry of readdirSync(root, { recursive: true })) {
    if (!entry.endsWith('.js')) continue;
    const result = spawnSync(process.execPath, ['--check', join(root, entry)], {
      stdio: 'inherit',
    });
    if (result.error) throw result.error;
    if (result.status !== 0) process.exit(result.status ?? 1);
  }
}
console.log('Syntax checks passed.');
