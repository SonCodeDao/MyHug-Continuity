import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { Store } from '../src/store.js';
import { createBackup, restoreBackup } from '../src/backup.js';

test('encrypted backup restores exact history, checkpoints and FTS safely', (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'continuity-backup-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const db = join(directory, 'live.sqlite');
  const archive = join(directory, 'copy.continuity-backup');
  const target = join(directory, 'restored.sqlite');
  const password = 'test-only-long-passphrase';
  const store = new Store(db, { initialize: true });
  const { memory } = store.remember('alpha', {
    kind: 'fact',
    content: 'SQLite example',
    source: 'test',
  });
  store.update('alpha', memory.id, { kind: 'fact', content: 'SQLite improved', source: 'test' });
  const checkpoint = store.createCheckpoint('alpha', {
    objective: 'SQLite',
    source: 'test',
    memoryIds: [memory.id],
  });
  store.close();
  assert.throws(() => createBackup(db, archive), /CONTINUITY_BACKUP_PASSWORD/);
  createBackup(db, archive, password);
  assert.throws(() => createBackup(db, archive, password), /already exists/);
  assert.equal(readFileSync(archive, 'utf8').includes('SQLite improved'), false);
  assert.throws(
    () => restoreBackup(archive, target, 'incorrect-passphrase'),
    /authentication failed/,
  );
  assert.equal(existsSync(target), false);
  assert.throws(() => restoreBackup(archive, db, password), /already exists/);
  restoreBackup(archive, target, password);
  const recovered = new Store(target, { readOnly: true });
  try {
    assert.equal(recovered.history('alpha', memory.id).length, 2);
    assert.equal(recovered.search('alpha', 'improved')[0].id, memory.id);
    assert.equal(recovered.checkpoint('alpha', checkpoint.id).claims.objective, 'SQLite');
  } finally {
    recovered.close();
  }
  const modified = JSON.parse(readFileSync(archive, 'utf8'));
  modified.sha256 = '0'.repeat(64);
  const corrupted = join(directory, 'corrupt.continuity-backup');
  const unusable = join(directory, 'unusable.sqlite');
  writeFileSync(corrupted, JSON.stringify(modified));
  assert.throws(() => restoreBackup(corrupted, unusable, password), /checksum/);
  assert.equal(existsSync(unusable), false);
});

test('explicit plaintext backup is recoverable without a passphrase', (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'continuity-backup-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const db = join(directory, 'live.sqlite');
  const archive = join(directory, 'plain.continuity-backup');
  const target = join(directory, 'restored.sqlite');
  const store = new Store(db, { initialize: true });
  store.close();
  assert.equal(createBackup(db, archive, undefined, true).encrypted, false);
  assert.equal(restoreBackup(archive, target).encryptedBackup, false);
  const restored = new Store(target, { readOnly: true });
  try {
    assert.equal(restored.status().memories, 0);
  } finally {
    restored.close();
  }
});
