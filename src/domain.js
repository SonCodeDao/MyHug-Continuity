import { createHash } from 'node:crypto';

export const kinds = [
  'preference',
  'working-style',
  'knowledge',
  'constraint',
  'decision',
  'fact',
  'observation',
  'failure',
  'progress',
  'session',
];

export function scope(value) {
  if (typeof value !== 'string' || !/^[a-z0-9][a-z0-9._-]{0,79}$/.test(value)) {
    throw new Error('Project scope must be a lowercase identifier (1–80 characters).');
  }
  return value;
}

export function string(value, label, max = 8192) {
  if (
    typeof value !== 'string' ||
    !value.trim() ||
    value.includes('\0') ||
    Buffer.byteLength(value, 'utf8') > max
  ) {
    throw new Error(label + ' must be non-empty text of at most ' + max + ' UTF-8 bytes.');
  }
  return value.trim();
}

export function integer(value, label, min, max) {
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    throw new Error(label + ' must be an integer between ' + min + ' and ' + max + '.');
  }
  return value;
}

export function memoryInput(input, confirmed = false) {
  if (!kinds.includes(input.kind))
    throw new Error('Unknown memory kind; choose ' + kinds.join(', '));
  return {
    kind: input.kind,
    content: string(input.content, 'Content'),
    source: string(input.source, 'Source', 512),
    verification: confirmed ? 'user-confirmed' : 'unverified',
    importance: integer(input.importance ?? 3, 'Importance', 1, 5),
  };
}

export function fingerprint(content) {
  return createHash('sha256').update(content.normalize('NFC').trim()).digest('hex');
}

export function ftsQuery(query) {
  const tokens = string(query, 'Query', 4096).match(/[\p{L}\p{N}]+/gu) ?? [];
  if (!tokens.length) throw new Error('Query must contain letters or numbers.');
  return [...new Set(tokens)]
    .slice(0, 32)
    .map((token) => '"' + token + '"')
    .join(' OR ');
}

export function record(value, label, allowed) {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    Object.keys(value).some((key) => !allowed.includes(key))
  ) {
    throw new Error('Invalid ' + label + ' object.');
  }
  return value;
}

export function textList(value, label, max = 50) {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > max) throw new Error('Invalid ' + label + ' list.');
  return value.map((item) => string(item, label, 1024));
}

export function checkpointInput(input) {
  record(input, 'checkpoint', [
    'objective',
    'completed',
    'pending',
    'decisions',
    'constraints',
    'failures',
    'verification',
    'memoryIds',
    'source',
  ]);
  return {
    objective: string(input.objective, 'Objective', 4096),
    completed: textList(input.completed, 'Completed work'),
    pending: textList(input.pending, 'Pending work'),
    decisions: textList(input.decisions, 'Decisions'),
    constraints: textList(input.constraints, 'Recorded constraints'),
    failures: textList(input.failures, 'Failures'),
    verification: textList(input.verification, 'Recorded verification results'),
    memoryIds: [...new Set(textList(input.memoryIds, 'Memory references', 150))],
    source: string(input.source, 'Source', 512),
  };
}
