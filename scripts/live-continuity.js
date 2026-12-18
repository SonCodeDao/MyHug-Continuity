// Explicit opt-in: this script invokes authenticated provider models on synthetic data.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { Store } from '../src/store.js';
import { handoff } from '../src/context.js';
import { captureHook } from '../src/hook.js';
import { integrationConfig } from '../src/integrations.js';

const { values } = parseArgs({
  options: {
    codex: { type: 'string', default: 'codex' },
    claude: { type: 'string', default: 'claude' },
    'require-both': { type: 'boolean', default: false },
  },
});
const directory = mkdtempSync(join(tmpdir(), 'continuity-live-'));
const root = join(directory, 'synthetic-project');
mkdirSync(root);
const db = join(directory, 'memory.sqlite');
const project = 'continuity-demo';
const firstMarker = 'ORCHID-' + randomUUID().slice(0, 8);
const secondMarker = 'VIOLET-' + randomUUID().slice(0, 8);
const constraint = 'Keep synthetic data local';
const pending = 'Run synthetic offline verification';
const report = {
  fixture: 'Synthetic data only',
  mode: values['require-both'] ? 'strict-live' : 'live-with-fixture-fallback',
  codex: {},
  claude: {},
};
const store = new Store(db, { initialize: true });

function run(command, args, cwd = root) {
  return spawnSync(command, args, {
    cwd,
    input: '',
    encoding: 'utf8',
    timeout: 120000,
    maxBuffer: 16 * 1024 * 1024,
    windowsHide: true,
  });
}

function events(result) {
  return (result.stdout ?? '').split(/\r?\n/).flatMap((line) => {
    try {
      return [JSON.parse(line)];
    } catch {
      return [];
    }
  });
}

function requireSuccess(result, label) {
  if (result.error) throw new Error(label + ' failed: ' + (result.error.code ?? 'process error'));
  if (result.status !== 0) throw new Error(label + ' exited with code ' + result.status);
}

function codexTurn(prompt, allowWrite) {
  const config = integrationConfig({ host: 'codex', project, root, db, allowWrite });
  const overrides = config.mcp
    .trim()
    .split('\n')
    .slice(1)
    .flatMap((line) => ['-c', 'mcp_servers.continuity.' + line.replace(' = ', '=')]);
  const result = run(values.codex, [
    'exec',
    '--ephemeral',
    '--ignore-user-config',
    '--no-subagents',
    '--sandbox',
    'read-only',
    '--skip-git-repo-check',
    '--cd',
    root,
    '-c',
    'approval_policy="never"',
    ...overrides,
    '--json',
    prompt,
  ]);
  requireSuccess(result, 'Codex model turn');
  const records = events(result);
  const calls = records
    .filter(
      (event) =>
        event.type === 'item.completed' &&
        event.item?.type === 'mcp_tool_call' &&
        event.item?.server === 'continuity' &&
        event.item?.status === 'completed' &&
        !event.item?.error,
    )
    .map((event) => event.item.tool);
  const final =
    records
      .filter(
        (event) =>
          event.type === 'item.completed' &&
          event.item?.type === 'agent_message' &&
          event.item?.phase === 'final_answer',
      )
      .at(-1)?.item.text ?? '';
  const usage = records.findLast((event) => event.type === 'turn.completed')?.usage;
  return { calls, final, usage };
}

function claudeTurn(prompt) {
  const config = integrationConfig({ host: 'claude-code', project, root, db, allowWrite: true });
  const configFile = join(directory, 'claude-mcp.json');
  writeFileSync(configFile, JSON.stringify(config.mcp), { mode: 0o600 });
  const result = run(values.claude, [
    '-p',
    '--output-format',
    'stream-json',
    '--verbose',
    '--strict-mcp-config',
    '--mcp-config',
    configFile,
    '--setting-sources',
    '',
    '--no-session-persistence',
    '--permission-mode',
    'default',
    '--tools',
    '',
    '--allowedTools',
    'mcp__continuity__handoff_latest',
    'mcp__continuity__memory_add',
    'mcp__continuity__checkpoint_create',
    '--',
    prompt,
  ]);
  requireSuccess(result, 'Claude model turn');
  const records = events(result);
  const calls = records
    .filter((event) => event.type === 'assistant')
    .flatMap((event) =>
      (event.message?.content ?? [])
        .filter((block) => block.type === 'tool_use' && block.name?.startsWith('mcp__continuity__'))
        .map((block) => block.name.split('__').at(-1)),
    );
  const final = records.findLast((event) => event.type === 'result');
  if (final?.is_error) throw new Error('Claude reported a model error.');
  return { calls, final: final?.result ?? '', usage: final?.usage };
}

function verifyAnswer(result, marker) {
  assert.ok(
    result.calls.includes('handoff_latest'),
    'Receiver must call Continuity handoff_latest.',
  );
  for (const text of [marker, pending, constraint])
    assert.ok(result.final.includes(text), 'Receiver missed a required continuity field.');
}

try {
  store.remember(
    project,
    { kind: 'constraint', source: 'synthetic:human', content: constraint },
    { confirmed: true },
  );
  store.remember('unrelated', {
    kind: 'decision',
    source: 'synthetic:other',
    content: 'Unrelated private marker',
  });
  const codexStatus = run(values.codex, ['login', 'status']);
  if (codexStatus.status !== 0) {
    report.crossProviderModelContinuity = 'blocked';
    throw new Error('Codex CLI is unavailable or has no authenticated session.');
  }

  const claudeStatus = run(values.claude, ['auth', 'status']);
  let claudeAuthenticated = false;
  if (claudeStatus.status === 0) {
    try {
      claudeAuthenticated = JSON.parse(claudeStatus.stdout).loggedIn === true;
    } catch {}
  }
  if (!claudeAuthenticated && values['require-both']) {
    report.codex.source = { status: 'not-run' };
    report.codex.receiver = { status: 'not-run' };
    report.claude.model = {
      status: 'blocked',
      reason: 'Claude Code CLI has no authenticated session. Provider access is required.',
    };
    report.crossProviderModelContinuity = 'blocked';
    throw new Error(
      'Strict live continuity requires authenticated Codex and Claude Code sessions. No model requests were made.',
    );
  }

  const source = codexTurn(
    'Authorized synthetic Continuity integration test. Only use Continuity MCP tools; do not modify files. ' +
      'Call memory_add with kind decision and content "Synthetic handoff marker: ' +
      firstMarker +
      '". ' +
      'Then call checkpoint_create with objective "Synthetic continuity task", pending ["' +
      pending +
      '"] and memoryIds containing the ID returned by memory_add. Report when both calls succeeded.',
    true,
  );
  assert.ok(
    source.calls.includes('memory_add') && source.calls.includes('checkpoint_create'),
    'Codex must write through MCP.',
  );
  const initial = handoff(store, project);
  assert.equal(initial.checkpoint.claims.source, 'mcp:codex');
  assert.deepEqual(initial.checkpoint.claims.pending, [pending]);
  assert.ok(initial.context.evidence.some((memory) => memory.content.includes(firstMarker)));
  report.codex.source = { status: 'passed', calls: source.calls, usage: source.usage };

  const receivePrompt =
    'Authorized synthetic continuity test. Use only Continuity MCP handoff_latest to read the current checkpoint. ' +
    'Return all exact synthetic handoff markers present in its evidence, pending work and confirmed user constraint from the returned JSON. Do not infer or guess.';
  if (claudeAuthenticated) {
    const received = claudeTurn(
      receivePrompt +
        ' After reading the packet, add an unverified progress memory ' +
        'with content "Synthetic handoff marker: ' +
        secondMarker +
        '" using memory_add. Create a new checkpoint via checkpoint_create ' +
        'with objective "Synthetic continuity task continued", the same pending work, and memoryIds of both source and progress memories. ' +
        'Include the original three values in the final response.',
    );
    verifyAnswer(received, firstMarker);
    assert.ok(
      received.calls.includes('memory_add') && received.calls.includes('checkpoint_create'),
    );
    const transferred = handoff(store, project);
    assert.equal(transferred.checkpoint.claims.source, 'mcp:claude-code');
    assert.ok(transferred.context.evidence.some((memory) => memory.content.includes(secondMarker)));
    report.claude.model = { status: 'passed', calls: received.calls, usage: received.usage };
  } else {
    report.claude.model = {
      status: 'unverified',
      reason: 'CLI unavailable or not authenticated; no Claude model request was made.',
    };
    const fence = '\x60\x60\x60';
    captureHook(
      store,
      { host: 'claude-code', root, project },
      {
        hook_event_name: 'Stop',
        session_id: 'synthetic-adapter-fixture',
        cwd: root,
        last_assistant_message:
          fence +
          'continuity-handoff-v1\n' +
          JSON.stringify({
            objective: 'Synthetic adapter continuation',
            pending: [pending],
            memories: [{ kind: 'progress', content: 'Synthetic handoff marker: ' + secondMarker }],
            memoryIds: initial.checkpoint.claims.memoryIds,
          }) +
          '\n' +
          fence,
      },
    );
    report.claude.adapterFixture = {
      status: 'passed',
      note: 'Deterministic Claude-shaped hook input, not a live Claude turn.',
    };
  }

  const receiver = codexTurn(receivePrompt, false);
  verifyAnswer(receiver, secondMarker);
  report.codex.receiver = { status: 'passed', calls: receiver.calls, usage: receiver.usage };
  report.crossProviderModelContinuity = claudeAuthenticated ? 'passed' : 'unverified';
  report.scopeIsolation = !handoff(store, project).context.evidence.some(
    (memory) => memory.project !== project,
  );
  assert.equal(report.scopeIsolation, true);
  console.log(JSON.stringify(report, null, 2));
} catch (error) {
  report.crossProviderModelContinuity ??= 'failed';
  report.failure = error.message;
  console.error(JSON.stringify(report, null, 2));
  process.exitCode = 1;
} finally {
  store.close();
  rmSync(directory, { recursive: true, force: true });
}
