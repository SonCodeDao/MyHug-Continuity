import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { Store } from '../src/store.js';
import { compileContext, handoff } from '../src/context.js';
import { createBackup, restoreBackup } from '../src/backup.js';

const directory = mkdtempSync(join(tmpdir(), 'continuity-benchmark-'));
const db = join(directory, 'memory.sqlite');
const archive = join(directory, 'backup.continuity-backup');
const recovered = join(directory, 'recovered.sqlite');
const store = new Store(db, { initialize: true });
const source = 'synthetic:benchmark';
function bytes(value) {
  return Buffer.byteLength(JSON.stringify(value));
}
try {
  for (let n = 0; n < 200; n++) {
    store.remember('benchmark', {
      kind: 'observation',
      source,
      content: 'Unrelated component log ' + n + ' ' + 'sample '.repeat(20),
    });
  }
  const relevant = [];
  for (let n = 0; n < 8; n++) {
    relevant.push(
      store.remember('benchmark', {
        kind: 'decision',
        source,
        content: 'Migrationcontinuity finding ' + n,
      }).memory.id,
    );
  }
  const constraint = store.remember(
    'benchmark',
    { kind: 'constraint', source: 'synthetic:human', content: 'Keep all storage local' },
    { confirmed: true },
  ).memory.id;
  store.remember('other', { kind: 'fact', source, content: 'Migrationcontinuity other project' });
  const checkpoint = store.createCheckpoint('benchmark', {
    objective: 'Migrationcontinuity',
    completed: ['Initial import'],
    pending: ['Run migration checks'],
    source,
    memoryIds: relevant,
  });
  const queryRuns = 20;
  const start = performance.now();
  let context;
  for (let n = 0; n < queryRuns; n++)
    context = compileContext(store, 'benchmark', 'migrationcontinuity', 12000);
  const retrievalMs = (performance.now() - start) / queryRuns;
  const retrieved = new Set(context.evidence.map((item) => item.id));
  const relevantFound = relevant.filter((id) => retrieved.has(id)).length;
  const packet = handoff(store, 'benchmark', checkpoint.id);
  const fullList = store.list('benchmark', 1000);
  const baselineInstructions = {
    constraint: 'Keep all storage local',
    objective: 'Migrationcontinuity',
  };
  assert.equal(relevantFound, relevant.length);
  assert.equal(retrieved.size, relevant.length);
  assert.equal(context.userConfirmedConstraints[0].id, constraint);
  assert.equal(packet.checkpoint.claims.pending[0], 'Run migration checks');
  const backupStart = performance.now();
  createBackup(db, archive, 'synthetic-only-passphrase');
  const backupMs = performance.now() - backupStart;
  const restoreStart = performance.now();
  restoreBackup(archive, recovered, 'synthetic-only-passphrase');
  const restoreMs = performance.now() - restoreStart;
  const restored = new Store(recovered, { readOnly: true });
  try {
    assert.deepEqual(restored.status(), store.status());
  } finally {
    restored.close();
  }
  console.log(
    JSON.stringify(
      {
        scenario:
          'Synthetic deterministic dataset; timings are host-specific. UTF-8 bytes are not model tokens.',
        records: fullList.length,
        relevantFound,
        relevantExpected: relevant.length,
        returnedEvidence: retrieved.size,
        contextBytes: bytes(context),
        fullListBytes: bytes(fullList),
        staticInstructionsBytes: bytes(baselineInstructions),
        staticInstructionsRelevantFacts: 0,
        handoffBytes: bytes(packet),
        constraintPreserved: true,
        checkpointPendingPreserved: true,
        meanRetrievalMs: retrievalMs,
        databaseBytes: statSync(db).size,
        encryptedBackupBytes: statSync(archive).size,
        backupMs,
        restoreMs,
        processRssBytes: process.memoryUsage().rss,
      },
      null,
      2,
    ),
  );
} finally {
  store.close();
  rmSync(directory, { recursive: true, force: true });
}
