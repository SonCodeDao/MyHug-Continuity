import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';

test('independent CLI processes import, persist, retrieve, and produce a handoff', (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'continuity-cli-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const db = join(directory, 'memory.sqlite');
  const cmd = (...args) =>
    JSON.parse(
      execFileSync(process.execPath, [resolve('src/cli.js'), ...args, '--db', db], {
        encoding: 'utf8',
      }),
    );
  const project = ['--project', 'example'];
  cmd('init');
  const added = cmd(
    'memory',
    'add',
    ...project,
    '--kind',
    'constraint',
    '--content',
    'Local storage',
    '--source',
    'human',
    '--confirm-user',
  );
  const imported = cmd('session', 'import', ...project, '--file', 'examples/session.json');
  const packet = cmd('handoff', ...project, '--id', imported.checkpoint.id);
  assert.equal(packet.context.userConfirmedConstraints[0].id, added.memory.id);
  assert.equal(packet.context.evidence.length, 2);
  assert.deepEqual(cmd('memory', 'list', '--project', 'other'), []);
  assert.equal(cmd('status').memories, 3);
  assert.equal(cmd('doctor').integrity[0].quick_check, 'ok');
  const refused = spawnSync(
    process.execPath,
    [resolve('src/cli.js'), 'memory', 'delete', ...project, '--id', added.memory.id, '--db', db],
    { encoding: 'utf8' },
  );
  assert.notEqual(refused.status, 0);
  assert.match(refused.stderr, /--yes/);
  cmd('memory', 'delete', ...project, '--id', added.memory.id, '--yes');
  assert.equal(cmd('status').memories, 2);
});
