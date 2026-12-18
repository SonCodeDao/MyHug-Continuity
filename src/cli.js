#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { homedir } from 'node:os';
import { Store } from './store.js';
import { compileContext, handoff } from './context.js';
import { inspectRepository } from './repository.js';
import { scope } from './domain.js';
import { integrationConfig, provider, setupIntegration } from './integrations.js';

const help = `MyHug Continuity — Many minds. One memory.

Usage: myhug-continuity <command> [options]
Global options after command: --db <path> (or CONTINUITY_DB), --help
Project commands require --project <lowercase-id>.

  init
  status
  doctor
  backup           --file <new-file> [--plain]
  restore          --file <backup-file> --db <new-database>
  serve            [--allow-write] [--provider codex|claude-code]
  integration config --provider codex|claude-code --root <directory> [--capture] [--allow-write]
  integration setup  --provider codex|claude-code --root <directory> [--capture] [--allow-write]
  hook capture     --provider codex|claude-code --root <directory> (Stop JSON on stdin)
  memory add       --kind <type> --content <text> --source <text> [--confirm-user] [--importance 1..5]
  memory list      [--limit <number>]
  memory search    --query <text> [--limit <number>]
  memory show      --id <id>
  memory update    --id <id> --kind <type> --content <text> --source <text> [--confirm-user] [--importance 1..5]
  memory history   --id <id>
  memory restore   --id <id> --version <number>
  memory delete    --id <id> --yes
  checkpoint create --file <checkpoint.json> [--repo <directory>]
  checkpoint list
  checkpoint show  --id <id>
  checkpoint delete --id <id> --yes
  session import   --file <session.json> [--repo <directory>]
  context compile  --query <text> [--budget <UTF-8 bytes>]
  handoff          [--id <checkpoint-id>] [--query <text>] [--budget <UTF-8 bytes>]

Kinds: preference, working-style, knowledge, constraint, decision,
       fact, observation, failure, progress, session.

All data output is JSON. A checkpoint input requires objective and source.
Only a human should use --confirm-user to attest information.`;

const specs = {
  init: [],
  status: [],
  doctor: [],
  backup: ['file', 'plain'],
  restore: ['file'],
  'memory add': ['project', 'kind', 'content', 'source', 'confirm-user', 'importance'],
  'memory list': ['project', 'limit'],
  'memory search': ['project', 'query', 'limit'],
  'memory show': ['project', 'id'],
  'memory update': ['project', 'id', 'kind', 'content', 'source', 'confirm-user', 'importance'],
  'memory history': ['project', 'id'],
  'memory restore': ['project', 'id', 'version'],
  'memory delete': ['project', 'id', 'yes'],
  'checkpoint create': ['project', 'file', 'repo'],
  'checkpoint list': ['project'],
  'checkpoint show': ['project', 'id'],
  'checkpoint delete': ['project', 'id', 'yes'],
  'session import': ['project', 'file', 'repo'],
  'context compile': ['project', 'query', 'budget'],
  handoff: ['project', 'id', 'query', 'budget'],
  serve: ['project', 'allow-write', 'provider'],
  'integration config': ['project', 'provider', 'root', 'capture', 'allow-write'],
  'integration setup': ['project', 'provider', 'root', 'capture', 'allow-write'],
  'hook capture': ['project', 'provider', 'root'],
};

const readCommands = new Set([
  'status',
  'doctor',
  'memory list',
  'memory search',
  'memory show',
  'memory history',
  'checkpoint list',
  'checkpoint show',
  'context compile',
  'handoff',
]);

function number(value, fallback) {
  if (value === undefined) return fallback;
  if (!/^\d+$/.test(value)) throw new Error('Expected a positive integer.');
  return Number(value);
}

function fileInput(path) {
  if (!path) throw new Error('--file is required.');
  if (!statSync(path).isFile() || statSync(path).size > 1024 * 1024)
    throw new Error('Expected a JSON file of at most 1 MiB.');
  const content = readFileSync(path, 'utf8');
  if (Buffer.byteLength(content) > 1024 * 1024) throw new Error('File exceeds 1 MiB.');
  return JSON.parse(content);
}

function defaultPath() {
  if (process.env.CONTINUITY_DB) return process.env.CONTINUITY_DB;
  if (process.env.AIONIS_DB) return process.env.AIONIS_DB;
  const choose = (current, legacy) =>
    existsSync(current) || !existsSync(legacy) ? current : legacy;
  switch (process.platform) {
    case 'win32':
      return choose(
        join(process.env.LOCALAPPDATA || homedir(), 'MyHug', 'Continuity', 'memory.sqlite'),
        join(process.env.LOCALAPPDATA || homedir(), 'MyHug', 'Aionis', 'memory.sqlite'),
      );
    case 'darwin':
      return choose(
        join(homedir(), 'Library', 'Application Support', 'MyHug Continuity', 'memory.sqlite'),
        join(homedir(), 'Library', 'Application Support', 'MyHug Aionis', 'memory.sqlite'),
      );
    default:
      return choose(
        join(
          process.env.XDG_DATA_HOME || join(homedir(), '.local', 'share'),
          'myhug-continuity',
          'memory.sqlite',
        ),
        join(
          process.env.XDG_DATA_HOME || join(homedir(), '.local', 'share'),
          'myhug-aionis',
          'memory.sqlite',
        ),
      );
  }
}

function confirmed(values) {
  return { confirmed: values['confirm-user'] === true };
}

function memory(values) {
  return {
    kind: values.kind,
    content: values.content,
    source: values.source,
    importance: number(values.importance, 3),
  };
}

function requireYes(values) {
  if (!values.yes) throw new Error('Deletion is permanent. Supply --yes to confirm.');
}

async function main(args) {
  const first = args.shift();
  if (!first || first === '--help' || first === '-h' || first === 'help') {
    console.log(help);
    return;
  }
  const command = ['memory', 'checkpoint', 'session', 'context', 'integration', 'hook'].includes(
    first,
  )
    ? first + ' ' + args.shift()
    : first;
  if (!Object.hasOwn(specs, command))
    throw new Error('Unknown command. Run myhug-continuity --help.');
  const options = Object.fromEntries(
    ['db', 'help', ...specs[command]].map((name) => [
      name,
      {
        type: ['help', 'confirm-user', 'yes', 'allow-write', 'plain', 'capture'].includes(name)
          ? 'boolean'
          : 'string',
      },
    ]),
  );
  const { values } = parseArgs({ args, options, strict: true });
  if (values.help) {
    console.log(help);
    return;
  }
  const project = specs[command].includes('project') ? scope(values.project) : undefined;
  const path = resolve(values.db ?? defaultPath());
  if (command === 'integration config' || command === 'integration setup') {
    const config = integrationConfig({
      host: values.provider,
      project,
      root: values.root,
      db: path,
      capture: values.capture === true,
      allowWrite: values['allow-write'] === true,
    });
    if (command === 'integration setup') {
      const existing = new Store(path, { readOnly: true });
      existing.close();
      console.log(JSON.stringify(setupIntegration(config)));
    } else {
      console.log(JSON.stringify(config));
    }
    return;
  }
  if (command === 'restore') {
    if (!values.db || !values.file)
      throw new Error('Restore requires --file and an explicit new --db path.');
    const { restoreBackup } = await import('./backup.js');
    console.log(
      JSON.stringify(
        restoreBackup(
          resolve(values.file),
          path,
          process.env.CONTINUITY_BACKUP_PASSWORD ?? process.env.AIONIS_BACKUP_PASSWORD,
        ),
      ),
    );
    return;
  }
  if (command === 'backup') {
    if (!values.file) throw new Error('Backup requires --file.');
    const { createBackup } = await import('./backup.js');
    console.log(
      JSON.stringify(
        createBackup(
          path,
          resolve(values.file),
          values.plain
            ? undefined
            : (process.env.CONTINUITY_BACKUP_PASSWORD ?? process.env.AIONIS_BACKUP_PASSWORD),
          values.plain === true,
        ),
      ),
    );
    return;
  }
  const store = new Store(path, {
    initialize: command === 'init',
    readOnly: readCommands.has(command) || (command === 'serve' && !values['allow-write']),
  });
  try {
    if (command === 'serve') {
      const { serve } = await import('./mcp.js');
      const host = values.provider === undefined ? undefined : provider(values.provider);
      await serve(store, project, values['allow-write'] === true, host);
      return;
    }
    if (command === 'hook capture') {
      const { readHookInput, captureHook } = await import('./hook.js');
      const event = await readHookInput(process.stdin);
      captureHook(store, { host: values.provider, project, root: values.root }, event);
      console.log('{}');
      return;
    }
    const repo = () => (values.repo ? inspectRepository(values.repo) : null);
    const run = {
      init: () => ({ database: path, ...store.status() }),
      status: () => ({ database: path, ...store.status() }),
      doctor: () => ({
        node: process.version,
        platform: process.platform,
        database: path,
        ...store.status(),
        integrity: store.db.prepare('PRAGMA quick_check').all(),
      }),
      'memory add': () => store.remember(project, memory(values), confirmed(values)),
      'memory list': () => store.list(project, number(values.limit, 100)),
      'memory search': () => store.search(project, values.query, number(values.limit, 50)),
      'memory show': () => store.get(project, values.id),
      'memory update': () => store.update(project, values.id, memory(values), confirmed(values)),
      'memory history': () => store.history(project, values.id),
      'memory restore': () => store.restoreVersion(project, values.id, number(values.version)),
      'memory delete': () => {
        requireYes(values);
        store.delete(project, values.id);
        return { deleted: values.id };
      },
      'checkpoint create': () => store.createCheckpoint(project, fileInput(values.file), repo()),
      'checkpoint list': () => store.checkpoints(project),
      'checkpoint show': () => store.checkpoint(project, values.id),
      'checkpoint delete': () => {
        requireYes(values);
        store.deleteCheckpoint(project, values.id);
        return { deleted: values.id };
      },
      'session import': () => store.importSession(project, fileInput(values.file), repo()),
      'context compile': () =>
        compileContext(store, project, values.query, number(values.budget, 12000)),
      handoff: () => handoff(store, project, values.id, values.query, number(values.budget, 12000)),
    }[command];
    console.log(JSON.stringify(run()));
  } finally {
    store.close();
  }
}

main(process.argv.slice(2)).catch((error) => {
  console.error('continuity: ' + error.message);
  process.exitCode = 1;
});
