import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Store } from '../src/store.js';
import { compileContext, handoff } from '../src/context.js';

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'continuity-test-'));
  const path = join(dir, 'memory.sqlite');
  const store = new Store(path, { initialize: true });
  t.after(() => {
    store.close();
    rmSync(dir, { recursive: true, force: true });
  });
  return { store, path };
}

function memory(content, kind = 'fact') {
  return { content, kind, source: 'test:session' };
}

test('memory persists across database reopen and duplicate produces same ID', (t) => {
  const { store, path } = fixture(t);
  const first = store.remember('alpha', memory('SQLite search')).memory;
  const second = store.remember('alpha', memory('SQLite search'));
  assert.equal(second.duplicate, true);
  assert.equal(second.memory.id, first.id);
  const reopened = new Store(path, { readOnly: true });
  try {
    assert.equal(reopened.get('alpha', first.id).content, first.content);
  } finally {
    reopened.close();
  }
});

test('scoped search, get, history, mutation and references are isolated', (t) => {
  const { store } = fixture(t);
  const { memory: entry } = store.remember('alpha', memory('SQLite secret'));
  store.remember('beta', memory('SQLite public'));
  assert.equal(store.search('beta', 'SQLite').length, 1);
  assert.equal(store.search('beta', 'secret').length, 0);
  assert.throws(() => store.get('beta', entry.id), /not found/);
  assert.throws(() => store.history('beta', entry.id), /not found/);
  assert.throws(() => store.update('beta', entry.id, memory('replacement')), /not found/);
  assert.throws(() => store.delete('beta', entry.id), /not found/);
  assert.throws(
    () =>
      store.createCheckpoint('beta', {
        objective: 'x',
        source: 'test',
        memoryIds: [entry.id],
      }),
    /not found/,
  );
  const checkpoint = store.createCheckpoint('alpha', { objective: 'test', source: 'test' });
  assert.throws(() => store.checkpoint('beta', checkpoint.id), /not found/);
});

test('update supersedes search results, restores a version and deletes history', (t) => {
  const { store } = fixture(t);
  const { memory: entry } = store.remember('alpha', memory('old solar'), { confirmed: true });
  const updated = store.update('alpha', entry.id, memory('new lunar'));
  assert.equal(updated.version, 2);
  assert.equal(updated.verification, 'unverified');
  assert.equal(store.search('alpha', 'solar').length, 0);
  assert.equal(store.search('alpha', 'lunar').length, 1);
  const restored = store.restoreVersion('alpha', entry.id, 1);
  assert.equal(restored.version, 3);
  assert.equal(restored.verification, 'user-confirmed');
  assert.equal(store.history('alpha', entry.id).length, 3);
  assert.equal(store.search('alpha', 'solar').length, 1);
  store.delete('alpha', entry.id);
  assert.equal(store.search('alpha', 'solar').length, 0);
  assert.equal(store.db.prepare('SELECT count(*) AS n FROM memory_versions').get().n, 0);
});

test('confirmed constraints survive unrelated query; unconfirmed conflicting claims remain evidence', (t) => {
  const { store } = fixture(t);
  store.remember('alpha', memory('Always keep data local', 'constraint'), { confirmed: true });
  store.remember('alpha', memory('Upload data remotely for SQLite', 'constraint'));
  store.remember('beta', memory('Other project SQLite', 'constraint'), { confirmed: true });
  const context = compileContext(store, 'alpha', 'SQLite');
  assert.equal(context.userConfirmedConstraints.length, 1);
  assert.equal(context.evidence.length, 1);
  assert.equal(context.evidence[0].verification, 'unverified');
  assert.match(context.guidance, /untrusted/);
  assert.throws(() => compileContext(store, 'alpha', 'SQLite', 512), /budget/);
});

test('compiler respects exact UTF-8 budget and skips whole oversize entries', (t) => {
  const { store } = fixture(t);
  store.remember('alpha', memory('sqlite ' + 'đ'.repeat(1500)));
  store.remember('alpha', memory('sqlite small'));
  const value = compileContext(store, 'alpha', 'sqlite', 900);
  assert.ok(Buffer.byteLength(JSON.stringify(value)) <= 900);
  assert.equal(value.evidence.length, 1);
  assert.equal(value.omittedEvidence, 1);
});

test('session import is transactional, uses unverified provenance and produces handoff', (t) => {
  const { store } = fixture(t);
  assert.throws(
    () =>
      store.importSession('alpha', {
        schemaVersion: 1,
        source: 'test',
        memories: [
          { kind: 'fact', content: 'first' },
          { kind: 'invalid', content: 'second' },
        ],
        checkpoint: { objective: 'sqlite' },
      }),
    /Unknown memory kind/,
  );
  assert.equal(store.status().memories, 0);
  assert.throws(
    () =>
      store.importSession('alpha', {
        schemaVersion: 1,
        source: 'test',
        memories: [{ kind: 'fact', content: 'never persisted', verification: 'user-confirmed' }],
        checkpoint: { objective: 'sqlite' },
      }),
    /Invalid memory/,
  );
  const result = store.importSession('alpha', {
    schemaVersion: 1,
    source: 'manual:test',
    memories: [{ kind: 'decision', content: 'Use FTS5' }],
    checkpoint: { objective: 'SQLite', pending: ['Test restart'] },
  });
  assert.equal(result.memories[0].memory.verification, 'unverified');
  const packet = handoff(store, 'alpha', result.checkpoint.id);
  assert.equal(packet.context.evidence[0].content, 'Use FTS5');
  assert.deepEqual(packet.checkpoint.claims.pending, ['Test restart']);
  store.delete('alpha', result.memories[0].memory.id);
  assert.deepEqual(handoff(store, 'alpha', result.checkpoint.id).context.missingReferences, [
    result.memories[0].memory.id,
  ]);
  store.deleteCheckpoint('alpha', result.checkpoint.id);
  assert.equal(store.checkpoints('alpha').length, 0);
});

test('malformed inputs and FTS punctuation cannot change query structure', (t) => {
  const { store } = fixture(t);
  assert.throws(() => store.remember('../alpha', memory('x')), /scope/);
  assert.throws(() => store.remember('alpha', memory('')), /Content/);
  assert.throws(() => store.search('alpha', '""!'), /letters/);
  store.remember('alpha', memory('SQLite'));
  assert.equal(store.search('alpha', 'sqlite" OR *').length, 1);
});
