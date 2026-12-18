import { createHash } from 'node:crypto';
import { record, scope, string } from './domain.js';
import { checkHookRoot, provider, rejectSensitive } from './integrations.js';

const fence = '\x60\x60\x60';
const prefix = fence + 'continuity-handoff-v1';
const legacyPrefix = fence + 'aionis-handoff-v1';
const maxHookBytes = 1024 * 1024;
const maxSummaryBytes = 64 * 1024;

export async function readHookInput(stream) {
  const chunks = [];
  let total = 0;
  for await (const chunk of stream) {
    const bytes = Buffer.from(chunk);
    total += bytes.length;
    if (total > maxHookBytes) throw new Error('Hook input exceeds the 1 MiB limit.');
    chunks.push(bytes);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new Error('Hook input must be valid JSON.');
  }
}

function parseSummary(message) {
  if (typeof message !== 'string') return null;
  const normalized = message.replaceAll('\r\n', '\n').trimEnd();
  const lines = normalized.split('\n');
  const openings = lines
    .map((line, index) => ([prefix, legacyPrefix].includes(line) ? index : -1))
    .filter((index) => index >= 0);
  const open = openings[0] ?? -1;
  if (open === -1) return null;
  if (openings.length !== 1 || lines.at(-1) !== fence || open >= lines.length - 2) {
    throw new Error('Expected one complete Continuity summary block at the end of the response.');
  }
  const content = lines.slice(open + 1, -1).join('\n');
  if (Buffer.byteLength(content) > maxSummaryBytes)
    throw new Error('Continuity summary exceeds 64 KiB.');
  let summary;
  try {
    summary = JSON.parse(content);
  } catch {
    throw new Error('Continuity summary must contain valid JSON.');
  }
  record(summary, 'hook summary', [
    'objective',
    'completed',
    'pending',
    'decisions',
    'constraints',
    'failures',
    'verification',
    'memoryIds',
    'memories',
  ]);
  rejectSensitive(summary);
  return summary;
}

function eventId(value, label) {
  const id = string(value, label, 128);
  if (!/^[A-Za-z0-9._:-]+$/.test(id)) throw new Error('Invalid hook event identifier.');
  return id;
}

export function captureHook(store, { host, project, root }, event) {
  provider(host);
  scope(project);
  if (!event || typeof event !== 'object' || Array.isArray(event))
    throw new Error('Invalid hook event.');
  if (event.hook_event_name !== 'Stop')
    throw new Error('Continuity capture accepts Stop events only.');
  checkHookRoot(root, event.cwd);
  const session = eventId(event.session_id, 'Session ID');
  const turn = host === 'codex' && event.turn_id != null ? eventId(event.turn_id, 'Turn ID') : '';
  const summary = parseSummary(event.last_assistant_message);
  if (!summary) return { captured: false };
  const { memories = [], ...checkpoint } = summary;
  const hash = createHash('sha256')
    .update(JSON.stringify([turn, summary]))
    .digest('hex');
  const source = 'hook:' + host + ':' + session + ':' + hash;
  const imported = store.importSession(
    project,
    { schemaVersion: 1, source, memories, checkpoint },
    null,
    { idempotent: true },
  );
  return { captured: true, ...imported };
}
