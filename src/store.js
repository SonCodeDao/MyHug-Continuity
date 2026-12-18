import { mkdirSync, existsSync, openSync, closeSync } from 'node:fs';
import { dirname } from 'node:path';
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import {
  checkpointInput,
  fingerprint,
  ftsQuery,
  integer,
  memoryInput,
  record,
  scope,
  string,
} from './domain.js';

export const schemaVersion = 1;
export const applicationId = 0x41494f4e;
export const migration = `
  CREATE TABLE memories (
    id TEXT PRIMARY KEY, project TEXT NOT NULL, kind TEXT NOT NULL,
    content TEXT NOT NULL, source TEXT NOT NULL, verification TEXT NOT NULL
      CHECK (verification IN ('unverified', 'user-confirmed')),
    importance INTEGER NOT NULL CHECK (importance BETWEEN 1 AND 5),
    fingerprint TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
    version INTEGER NOT NULL CHECK (version > 0),
    UNIQUE(project, kind, fingerprint)
  ) STRICT;
  CREATE INDEX memories_project ON memories(project, updated_at);
  CREATE TABLE memory_versions (
    memory_id TEXT NOT NULL REFERENCES memories(id) ON DELETE CASCADE,
    version INTEGER NOT NULL, snapshot TEXT NOT NULL, PRIMARY KEY(memory_id, version)
  ) STRICT;
  CREATE VIRTUAL TABLE memory_fts USING fts5(
    content, content='memories', content_rowid='rowid', tokenize='unicode61'
  );
  INSERT INTO memory_fts(memory_fts,rank) VALUES('secure-delete',1);
  CREATE TRIGGER memories_insert AFTER INSERT ON memories BEGIN
    INSERT INTO memory_fts(rowid,content) VALUES(new.rowid,new.content);
  END;
  CREATE TRIGGER memories_delete AFTER DELETE ON memories BEGIN
    INSERT INTO memory_fts(memory_fts,rowid,content) VALUES('delete',old.rowid,old.content);
  END;
  CREATE TRIGGER memories_update AFTER UPDATE OF content ON memories BEGIN
    INSERT INTO memory_fts(memory_fts,rowid,content) VALUES('delete',old.rowid,old.content);
    INSERT INTO memory_fts(rowid,content) VALUES(new.rowid,new.content);
  END;
  CREATE TABLE checkpoints (
    id TEXT PRIMARY KEY, project TEXT NOT NULL, created_at TEXT NOT NULL, snapshot TEXT NOT NULL
  ) STRICT;
  CREATE INDEX checkpoints_project ON checkpoints(project, created_at);
`;

const columns =
  'id, project, kind, content, source, verification, importance, created_at, updated_at, version';
const now = () => new Date().toISOString();

export class Store {
  constructor(path, { initialize = false, readOnly = false } = {}) {
    if (!initialize && !existsSync(path))
      throw new Error('Database missing. Run myhug-continuity init first.');
    if (initialize) {
      mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
      try {
        closeSync(openSync(path, 'wx', 0o600));
      } catch (error) {
        if (error.code !== 'EEXIST') throw error;
      }
    }
    this.db = new DatabaseSync(path, {
      readOnly,
      enableForeignKeyConstraints: true,
      timeout: 5000,
    });
    try {
      this.db.exec('PRAGMA busy_timeout = 5000; PRAGMA trusted_schema = OFF;');
      if (initialize) {
        this.transaction(() => {
          const version = this.db.prepare('PRAGMA user_version').get().user_version;
          const appId = this.db.prepare('PRAGMA application_id').get().application_id;
          if (version === 0 && appId === 0) {
            const tables = this.db
              .prepare("SELECT count(*) AS n FROM sqlite_schema WHERE name NOT LIKE 'sqlite_%'")
              .get().n;
            if (tables) throw new Error('Refusing to initialize a non-Continuity database.');
            this.db.exec(migration);
            this.db.exec(
              'PRAGMA application_id = ' +
                applicationId +
                '; PRAGMA user_version = ' +
                schemaVersion,
            );
          }
          this.checkSchema();
        });
      } else {
        this.checkSchema();
      }
      if (!readOnly) this.db.exec('PRAGMA secure_delete = ON;');
    } catch (error) {
      this.db.close();
      throw error;
    }
  }

  checkSchema() {
    if (
      this.db.prepare('PRAGMA application_id').get().application_id !== applicationId ||
      this.db.prepare('PRAGMA user_version').get().user_version !== schemaVersion
    ) {
      throw new Error('Unsupported database format or schema version.');
    }
  }

  close() {
    this.db.close();
  }

  readSnapshot(operation) {
    return this.transaction(operation, false);
  }

  transaction(operation, immediate = true) {
    this.db.exec(immediate ? 'BEGIN IMMEDIATE' : 'BEGIN');
    try {
      const result = operation();
      this.db.exec('COMMIT');
      return result;
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  status() {
    return {
      schemaVersion,
      memories: this.db.prepare('SELECT count(*) AS n FROM memories').get().n,
      checkpoints: this.db.prepare('SELECT count(*) AS n FROM checkpoints').get().n,
      sqliteVersion: this.db.prepare('SELECT sqlite_version() AS version').get().version,
    };
  }

  get(project, id) {
    const found = this.db
      .prepare('SELECT ' + columns + ' FROM memories WHERE project=? AND id=?')
      .get(scope(project), string(id, 'Memory ID', 80));
    if (!found) throw new Error('Memory not found in this project.');
    return found;
  }

  remember(project, input, { confirmed = false } = {}) {
    return this.transaction(() => this.insertMemory(project, input, confirmed));
  }

  insertMemory(project, input, confirmed) {
    const data = memoryInput(input, confirmed);
    const hash = fingerprint(data.content);
    const duplicate = this.db
      .prepare('SELECT ' + columns + ' FROM memories WHERE project=? AND kind=? AND fingerprint=?')
      .get(scope(project), data.kind, hash);
    if (duplicate) return { memory: duplicate, duplicate: true };
    const id = randomUUID();
    const time = now();
    this.db
      .prepare('INSERT INTO memories VALUES(?,?,?,?,?,?,?,?,?,?,1)')
      .run(
        id,
        project,
        data.kind,
        data.content,
        data.source,
        data.verification,
        data.importance,
        hash,
        time,
        time,
      );
    const memory = this.get(project, id);
    this.saveVersion(memory);
    return { memory, duplicate: false };
  }

  saveVersion(memory) {
    this.db
      .prepare('INSERT INTO memory_versions VALUES(?,?,?)')
      .run(memory.id, memory.version, JSON.stringify(memory));
  }

  history(project, id) {
    this.get(project, id);
    return this.db
      .prepare('SELECT snapshot FROM memory_versions WHERE memory_id=? ORDER BY version DESC')
      .all(id)
      .map((row) => JSON.parse(row.snapshot));
  }

  update(project, id, input, { confirmed = false } = {}) {
    return this.transaction(() => this.replaceMemory(project, id, input, confirmed));
  }

  replaceMemory(project, id, input, confirmed) {
    const existing = this.get(project, id);
    const data = memoryInput(input, confirmed);
    const hash = fingerprint(data.content);
    if (
      this.db
        .prepare('SELECT id FROM memories WHERE project=? AND kind=? AND fingerprint=? AND id<>?')
        .get(project, data.kind, hash, id)
    )
      throw new Error('Update duplicates another memory.');
    this.db
      .prepare(
        'UPDATE memories SET kind=?,content=?,source=?,verification=?,importance=?,fingerprint=?,updated_at=?,version=? WHERE project=? AND id=?',
      )
      .run(
        data.kind,
        data.content,
        data.source,
        data.verification,
        data.importance,
        hash,
        now(),
        existing.version + 1,
        project,
        id,
      );
    const memory = this.get(project, id);
    this.saveVersion(memory);
    return memory;
  }

  restoreVersion(project, id, version) {
    return this.transaction(() => {
      this.get(project, id);
      const previous = this.db
        .prepare('SELECT snapshot FROM memory_versions WHERE memory_id=? AND version=?')
        .get(id, integer(version, 'Version', 1, Number.MAX_SAFE_INTEGER));
      if (!previous) throw new Error('Version not found.');
      const data = JSON.parse(previous.snapshot);
      return this.replaceMemory(project, id, data, data.verification === 'user-confirmed');
    });
  }

  delete(project, id) {
    return this.transaction(() => {
      this.get(project, id);
      this.db.prepare('DELETE FROM memories WHERE project=? AND id=?').run(project, id);
    });
  }

  list(project, limit = 100) {
    return this.db
      .prepare(
        'SELECT ' + columns + ' FROM memories WHERE project=? ORDER BY updated_at DESC,id LIMIT ?',
      )
      .all(scope(project), integer(limit, 'Limit', 1, 1000));
  }

  constraints(project) {
    return this.db
      .prepare(
        'SELECT ' +
          columns +
          ' FROM memories WHERE project=? AND kind=? AND verification=? ORDER BY importance DESC,updated_at DESC,id',
      )
      .all(scope(project), 'constraint', 'user-confirmed');
  }

  search(project, query, limit = 50) {
    return this.db
      .prepare(
        'SELECT ' +
          columns
            .split(', ')
            .map((column) => 'm.' + column)
            .join(', ') +
          ' FROM memory_fts JOIN memories m ON m.rowid=memory_fts.rowid WHERE memory_fts MATCH ? AND m.project=?' +
          " ORDER BY CASE m.verification WHEN 'user-confirmed' THEN 0 ELSE 1 END, bm25(memory_fts), m.importance DESC,m.updated_at DESC,m.id LIMIT ?",
      )
      .all(ftsQuery(query), scope(project), integer(limit, 'Limit', 1, 1000));
  }

  createCheckpoint(project, input, repository = null) {
    return this.transaction(() => this.insertCheckpoint(project, input, repository));
  }

  insertCheckpoint(project, input, repository = null) {
    scope(project);
    const data = checkpointInput(input);
    for (const id of data.memoryIds) this.get(project, id);
    const checkpoint = { id: randomUUID(), project, createdAt: now(), claims: data, repository };
    this.db
      .prepare('INSERT INTO checkpoints VALUES(?,?,?,?)')
      .run(checkpoint.id, project, checkpoint.createdAt, JSON.stringify(checkpoint));
    return checkpoint;
  }

  checkpoint(project, id) {
    const row = this.db
      .prepare('SELECT snapshot FROM checkpoints WHERE project=? AND id=?')
      .get(scope(project), string(id, 'Checkpoint ID', 80));
    if (!row) throw new Error('Checkpoint not found in this project.');
    return JSON.parse(row.snapshot);
  }

  checkpoints(project) {
    return this.db
      .prepare(
        'SELECT snapshot FROM checkpoints WHERE project=? ORDER BY created_at DESC,rowid DESC LIMIT 100',
      )
      .all(scope(project))
      .map((row) => JSON.parse(row.snapshot));
  }

  latestCheckpoint(project) {
    const row = this.db
      .prepare(
        'SELECT snapshot FROM checkpoints WHERE project=? ORDER BY created_at DESC,rowid DESC LIMIT 1',
      )
      .get(scope(project));
    if (!row) throw new Error('No checkpoint exists in this project.');
    return JSON.parse(row.snapshot);
  }

  deleteCheckpoint(project, id) {
    return this.transaction(() => {
      this.checkpoint(project, id);
      this.db.prepare('DELETE FROM checkpoints WHERE project=? AND id=?').run(project, id);
    });
  }

  importSession(project, input, repository = null, { idempotent = false } = {}) {
    scope(project);
    record(input, 'session', ['schemaVersion', 'source', 'memories', 'checkpoint']);
    if (
      input.schemaVersion !== 1 ||
      !Array.isArray(input.memories) ||
      input.memories.length > 100
    ) {
      throw new Error('Expected session schema version 1 and at most 100 memories.');
    }
    const source = string(input.source, 'Session source', 512);
    return this.transaction(() => {
      if (idempotent) {
        const previous = this.db
          .prepare(
            "SELECT snapshot FROM checkpoints WHERE project=? AND json_extract(snapshot, '$.claims.source')=? LIMIT 1",
          )
          .get(project, source);
        if (previous)
          return { memories: [], checkpoint: JSON.parse(previous.snapshot), duplicate: true };
      }
      const memories = input.memories.map((item) => {
        record(item, 'memory', ['kind', 'content', 'importance']);
        return this.insertMemory(project, { ...item, source }, false);
      });
      record(input.checkpoint, 'checkpoint', [
        'objective',
        'completed',
        'pending',
        'decisions',
        'constraints',
        'failures',
        'verification',
        'memoryIds',
      ]);
      const claims = checkpointInput({ ...input.checkpoint, source });
      claims.memoryIds = [
        ...new Set([...claims.memoryIds, ...memories.map((item) => item.memory.id)]),
      ];
      const checkpoint = this.insertCheckpoint(project, claims, repository);
      return { memories, checkpoint };
    });
  }
}
