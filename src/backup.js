import {
  closeSync,
  existsSync,
  fstatSync,
  fsyncSync,
  linkSync,
  openSync,
  readFileSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  randomUUID,
  scryptSync,
} from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { applicationId, migration, schemaVersion, Store } from './store.js';

const format = 'myhug-continuity-backup';
const legacyFormat = 'myhug-aionis-backup';
const maxBytes = 128 * 1024 * 1024;
const maxFileBytes = Math.ceil((maxBytes * 4) / 3) + 4096;
const aad = Buffer.from(format + ':1:' + schemaVersion);
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');

function key(password, salt) {
  if (typeof password !== 'string' || password.length < 12 || Buffer.byteLength(password) > 1024) {
    throw new Error('Set CONTINUITY_BACKUP_PASSWORD to a passphrase of at least 12 characters.');
  }
  return scryptSync(password, salt, 32, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
}

function binary(value, name, length) {
  if (typeof value !== 'string' || value.length > maxFileBytes)
    throw new Error('Invalid backup ' + name);
  const bytes = Buffer.from(value, 'base64');
  if (bytes.toString('base64') !== value || (length !== undefined && bytes.length !== length)) {
    throw new Error('Invalid backup ' + name);
  }
  return bytes;
}

function exclusiveFile(path, bytes) {
  // Stage on the same volume and publish using a hard link, which fails if the destination exists.
  const staging = join(dirname(path), '.continuity-' + randomUUID() + '.tmp');
  const fd = openSync(staging, 'wx', 0o600);
  try {
    try {
      writeFileSync(fd, bytes);
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
    linkSync(staging, path);
  } finally {
    unlinkSync(staging);
  }
}

function schema(db) {
  return JSON.stringify(
    db.prepare('SELECT type,name,tbl_name,sql FROM sqlite_schema ORDER BY type,name').all(),
  );
}

function validate(bytes) {
  if (bytes.length === 0 || bytes.length > maxBytes)
    throw new Error('Backup database exceeds size limit.');
  const original = new DatabaseSync(':memory:');
  const expected = new DatabaseSync(':memory:');
  try {
    original.deserialize(bytes);
    original.exec('PRAGMA trusted_schema=OFF; PRAGMA foreign_keys=ON;');
    if (
      original.prepare('PRAGMA application_id').get().application_id !== applicationId ||
      original.prepare('PRAGMA user_version').get().user_version !== schemaVersion
    ) {
      throw new Error('Backup contains an unsupported database.');
    }
    expected.exec(migration);
    if (schema(original) !== schema(expected))
      throw new Error('Backup schema differs from the supported schema.');
    const integrity = original.prepare('PRAGMA integrity_check').all();
    if (
      integrity.length !== 1 ||
      integrity[0].integrity_check !== 'ok' ||
      original.prepare('PRAGMA foreign_key_check').all().length !== 0
    ) {
      throw new Error('Backup database failed integrity validation.');
    }
    original.exec("INSERT INTO memory_fts(memory_fts,rank) VALUES('integrity-check',1)");
  } finally {
    original.close();
    expected.close();
  }
}

export function createBackup(databasePath, destination, password, plain = false) {
  if (existsSync(destination)) throw new Error('Backup destination already exists.');
  if (!plain && !password)
    throw new Error('Set CONTINUITY_BACKUP_PASSWORD or explicitly select --plain.');
  const store = new Store(databasePath, { readOnly: true });
  let bytes;
  try {
    store.db.exec('BEGIN');
    try {
      // Acquire a read snapshot before serializing.
      store.status();
      const pageSize = store.db.prepare('PRAGMA page_size').get().page_size;
      const pages = store.db.prepare('PRAGMA page_count').get().page_count;
      if (pageSize * pages > maxBytes) throw new Error('Database exceeds backup size limit.');
      bytes = Buffer.from(store.db.serialize());
    } finally {
      store.db.exec('ROLLBACK');
    }
  } finally {
    store.close();
  }
  validate(bytes);

  let payload = bytes;
  let encryption = null;
  if (!plain) {
    const salt = randomBytes(16);
    const nonce = randomBytes(12);
    const derived = key(password, salt);
    try {
      const cipher = createCipheriv('aes-256-gcm', derived, nonce);
      cipher.setAAD(aad);
      payload = Buffer.concat([cipher.update(bytes), cipher.final()]);
      encryption = {
        algorithm: 'aes-256-gcm',
        kdf: 'scrypt-n32768-r8-p1',
        salt: salt.toString('base64'),
        nonce: nonce.toString('base64'),
        tag: cipher.getAuthTag().toString('base64'),
      };
    } finally {
      derived.fill(0);
    }
  }
  const envelope = {
    format,
    version: 1,
    schemaVersion,
    encryption,
    sha256: digest(payload),
    payload: payload.toString('base64'),
  };
  exclusiveFile(destination, JSON.stringify(envelope));
  return { destination, encrypted: !plain, bytes: payload.length };
}

export function restoreBackup(source, destination, password) {
  if (
    [destination, destination + '-journal', destination + '-wal', destination + '-shm'].some(
      (path) => existsSync(path),
    )
  )
    throw new Error(
      'Restore destination or its SQLite sidecar already exists. Choose a new database path.',
    );
  const fd = openSync(source, 'r');
  let envelope;
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size > maxFileBytes)
      throw new Error('Invalid or oversized backup file.');
    const serialized = readFileSync(fd);
    if (serialized.length > maxFileBytes) throw new Error('Oversized backup file.');
    envelope = JSON.parse(serialized.toString('utf8'));
  } finally {
    closeSync(fd);
  }

  if (
    !envelope ||
    ![format, legacyFormat].includes(envelope.format) ||
    envelope.version !== 1 ||
    envelope.schemaVersion !== schemaVersion
  )
    throw new Error('Unsupported Continuity backup format.');
  const payload = binary(envelope.payload, 'payload');
  if (payload.length > maxBytes || envelope.sha256 !== digest(payload))
    throw new Error('Backup checksum mismatch.');
  let bytes = payload;
  if (envelope.encryption !== null) {
    const encryption = envelope.encryption;
    if (
      !encryption ||
      encryption.algorithm !== 'aes-256-gcm' ||
      encryption.kdf !== 'scrypt-n32768-r8-p1'
    ) {
      throw new Error('Unsupported backup encryption.');
    }
    const salt = binary(encryption.salt, 'salt', 16);
    const nonce = binary(encryption.nonce, 'nonce', 12);
    const tag = binary(encryption.tag, 'tag', 16);
    const derived = key(password, salt);
    try {
      const decipher = createDecipheriv('aes-256-gcm', derived, nonce);
      decipher.setAAD(Buffer.from(envelope.format + ':1:' + schemaVersion));
      decipher.setAuthTag(tag);
      bytes = Buffer.concat([decipher.update(payload), decipher.final()]);
    } catch {
      throw new Error('Backup authentication failed (incorrect password or corrupted backup).');
    } finally {
      derived.fill(0);
    }
  }
  validate(bytes);
  exclusiveFile(destination, bytes);
  return { destination, schemaVersion, encryptedBackup: envelope.encryption !== null };
}
