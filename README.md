# MyHug Aionis

**Many minds. One memory.**

Aionis is a local memory and continuity engine for development agents. It captures structured session information, preserves provenance and user-confirmed constraints, retrieves relevant memory, and transfers checkpoints between agents using portable JSON.

Status: 0.2.0 coding-agent integration milestone, validated on Windows. Codex model-driven MCP calls and Claude Code MCP health checks have been verified.

## Quick start

Requirements: Node.js 26.1 or newer within 26.x, npm, and Git (for repository observation and development). Node includes SQLite. Dependency installation requires registry access; local memory operations require no provider credentials, model, GPU, paid API, or network.

From the repository in PowerShell 7:

```powershell
npm ci
npm run build
npm test
npm run demo
```

The demo uses a disposable database and separate CLI processes. To retain your own project data:

```powershell
$env:AIONIS_DB = Join-Path $PWD '.aionis\memory.sqlite'
node src/cli.js init
node src/cli.js memory add --project sample --kind constraint --content 'Keep storage local' --source 'human:manual' --confirm-user
$session = node src/cli.js session import --project sample --file examples/session.json | ConvertFrom-Json
node src/cli.js memory search --project sample --query 'SQLite'
node src/cli.js handoff --project sample --id $session.checkpoint.id | Set-Content -Encoding utf8 .aionis/handoff.json
node src/cli.js status
node src/cli.js doctor
```

Review the handoff and provide it as context to the receiving agent. Its checkpoint includes reported progress, pending work and optional local Git observation. Independently assess claims and current authorization.

Run `node src/cli.js --help` for all commands. The npm package declares the `aionis` executable for future local installation and distribution. No package has been published.

## Implemented features

- Project-scoped CRUD, stable IDs, version history, duplicate detection, provenance, importance and explicit human confirmation.
- SQLite schema migrations, FTS5 deterministic retrieval, current-version search and atomic structured session import.
- Context compilation with confirmed constraints, evidence, byte budgets and missing-reference reporting.
- Checkpoints with objective, completed/pending work, decisions, constraints, failures, verification claims and optional Git observation.
- Portable handoffs, latest-checkpoint retrieval, provider-labeled stdio MCP, encrypted and explicit plaintext backups, safe recovery to a new database.
- Project-local Codex and Claude Code setup and opt-in capture of explicit structured final-response summaries.

## Usage

The examples below use the executable name. From source, replace `aionis` with `node src/cli.js`.

```text
aionis init
aionis status
aionis doctor
aionis memory add --project sample --kind decision --content "Use FTS5" --source "manual:session"
aionis memory list --project sample
aionis memory search --project sample --query "FTS5"
aionis memory show --project sample --id <memory-id>
aionis memory update --project sample --id <memory-id> --kind decision --content "Use SQLite FTS5" --source "manual:review"
aionis memory history --project sample --id <memory-id>
aionis memory restore --project sample --id <memory-id> --version 1
aionis memory delete --project sample --id <memory-id> --yes
aionis checkpoint create --project sample --file examples/checkpoint.json --repo .
aionis checkpoint list --project sample
aionis checkpoint show --project sample --id <checkpoint-id>
aionis checkpoint delete --project sample --id <checkpoint-id> --yes
aionis context compile --project sample --query "search" --budget 12000
aionis handoff --project sample --id <checkpoint-id>
aionis handoff --project sample
aionis serve --project sample
```

All commands accept `--db <path>` after the command. Project identifiers are explicit lowercase identifiers of 1–80 characters. List defaults to 100 and supports up to 1,000 entries. Checkpoint list shows up to 100 recent entries.

Default database locations:

- Windows: %LOCALAPPDATA%\MyHug\Aionis\memory.sqlite
- macOS: ~/Library/Application Support/MyHug Aionis/memory.sqlite
- Linux: $XDG_DATA_HOME/myhug-aionis/memory.sqlite or ~/.local/share/myhug-aionis/memory.sqlite

Use `--confirm-user` only for human-authorized content. Updates create a new current version and default to unverified unless confirmed again. Duplicates return the existing ID. Restore creates a new version with the historical content and verification status. Delete removes the current record and history; old checkpoint references may remain and are reported as missing.

## Backup and recovery

The live database is plaintext. Encrypted backups use AES-256-GCM and scrypt. PowerShell 7 example:

```powershell
$env:AIONIS_BACKUP_PASSWORD = Read-Host 'Backup passphrase (at least 12 characters)' -MaskInput
try {
  node src/cli.js backup --file .aionis/sample.aionis-backup
  node src/cli.js restore --file .aionis/sample.aionis-backup --db .aionis/recovered.sqlite
  node src/cli.js doctor --db .aionis/recovered.sqlite
} finally {
  Remove-Item Env:AIONIS_BACKUP_PASSWORD
}
```

Use `--plain` only for a deliberately unencrypted copy. Destinations must have existing parent directories and support hard links. Existing destinations are refused. Recovery validates format, checksum, schema and database integrity before publishing a new database. Keep the passphrase and test restoration. See [Security](SECURITY.md).

## Integrations

Agents can retrieve the latest handoff via MCP, with each model session sharing only its configured project. MCP defaults to read-only access; `--allow-write` enables unverified evidence and checkpoint creation. Generate or install project-local host configuration using `integration config` or `integration setup`. The optional `--capture` flag installs a Stop hook that captures an explicitly marked, structured summary. Client-specific configuration and verification steps are documented in [integrations](docs/integrations.md).

## Documentation

- [Research](docs/research.md), [ADR](docs/adr/0001-runtime.md) and [architecture](docs/architecture.md)
- [Testing and benchmark results](docs/testing.md), [progress and known limits](docs/progress.md)
- [Contributing](CONTRIBUTING.md), [Security](SECURITY.md), [Changelog](CHANGELOG.md)

Native session resumption, semantic embeddings, sync, advanced verified learning, desktop UI and account-level authorization remain planned. Live Codex model calls and Claude Code connection were validated. Live Claude model calls and end-to-end cross-provider model continuity require Claude authentication. Actual host-dispatched Stop hooks require host-specific trust and verification.

Licensed under [Apache License 2.0](LICENSE).
