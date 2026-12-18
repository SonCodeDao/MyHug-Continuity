import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';

const dir = mkdtempSync(join(tmpdir(), 'continuity-demo-'));
const db = join(dir, 'memory.sqlite');
const call = (...args) =>
  JSON.parse(
    execFileSync(process.execPath, [resolve('src/cli.js'), ...args, '--db', db], {
      encoding: 'utf8',
    }),
  );
const project = ['--project', 'demo'];
try {
  call('init');
  call(
    'memory',
    'add',
    ...project,
    '--kind',
    'constraint',
    '--content',
    'Keep storage local',
    '--source',
    'demo:human',
    '--confirm-user',
  );
  const imported = call('session', 'import', ...project, '--file', 'examples/session.json');
  const packet = call('handoff', ...project, '--id', imported.checkpoint.id);
  assert.equal(packet.context.userConfirmedConstraints.length, 1);
  assert.equal(packet.context.evidence.length, 2);
  assert.equal(call('status').memories, 3);
  assert.deepEqual(call('memory', 'list', '--project', 'different-project'), []);
  console.log(JSON.stringify(packet, null, 2));
  console.log('Demo passed: separate processes preserved memory and generated a scoped handoff.');
} finally {
  rmSync(dir, { recursive: true, force: true });
}
