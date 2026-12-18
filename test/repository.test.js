import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inspectRepository } from '../src/repository.js';

test('repository observation works before and after first commit without changing Git state', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'continuity-git-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const git = (...args) =>
    execFileSync('git', ['-C', dir, ...args], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
  git('init', '-b', 'main');
  const file = join(dir, 'test.txt');
  writeFileSync(file, 'initial');
  const unborn = inspectRepository(dir);
  assert.equal(unborn.head, null);
  assert.equal(unborn.branch, 'main');
  assert.equal(unborn.dirty, true);
  git('add', 'test.txt');
  git(
    '-c',
    'user.name=Test',
    '-c',
    'user.email=test@example.invalid',
    '-c',
    'commit.gpgsign=false',
    'commit',
    '-m',
    'Synthetic fixture',
  );
  writeFileSync(file, 'changed');
  const before = git('status', '--porcelain=v1');
  const index = readFileSync(join(dir, '.git', 'index'));
  const observed = inspectRepository(dir);
  assert.equal(observed.head, git('rev-parse', 'HEAD'));
  assert.equal(observed.dirty, true);
  assert.equal(git('status', '--porcelain=v1'), before);
  assert.deepEqual(readFileSync(join(dir, '.git', 'index')), index);
  assert.equal(readFileSync(file, 'utf8'), 'changed');
});
