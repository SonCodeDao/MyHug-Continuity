<div align="center">

# MyHug Continuity

**Many minds. One memory.**

Local-first, model-agnostic memory and task continuity for AI coding agents.

[![CI](https://github.com/SonCodeDao/MyHug-Continuity/actions/workflows/ci.yml/badge.svg)](https://github.com/SonCodeDao/MyHug-Continuity/actions/workflows/ci.yml)
[![License: Apache 2.0](https://img.shields.io/badge/License-Apache%202.0-blue.svg)](LICENSE)
![Status](https://img.shields.io/badge/status-early%20development-orange)
![Node.js](https://img.shields.io/badge/Node.js-26.x-339933)

[Quick start](#quick-start) · [Agent integrations](#agent-integrations) · [Validation](#validation) · [Roadmap](#roadmap)

</div>

## Why Continuity?

MyHug Continuity was previously named MyHug Aionis. The rename distinguishes this independently developed project from other memory products. Existing SQLite databases and version-1 backups remain compatible.

Every new AI session has to rediscover what the previous one learned. Switching agents can also mean losing decisions, project constraints, verification results and unfinished work.

MyHug Continuity gives a project its own durable memory. Record relevant knowledge, compile context for the next task, and hand off progress between compatible agents through a shared local SQLite database.

**Your project context stays under your control.** The engine runs locally without a mandatory account, cloud backend, paid API, language model or GPU.

## What it does

| Capability | What you can do |
|---|---|
| **Project memory** | Store, search, update, review and restore scoped knowledge with provenance and version history. |
| **Context compilation** | Retrieve relevant evidence and preserve human-confirmed constraints within a byte budget. |
| **Task continuity** | Record objectives, decisions, completed work, pending tasks and Git observations as checkpoints. |
| **Agent handoff** | Retrieve the latest checkpoint and context through CLI or project-scoped MCP. |
| **Opt-in capture** | Capture deliberately marked summaries from supported agent Stop-event adapters. |
| **Recovery** | Create encrypted backups and restore to a new database with integrity checks. |

## How it works

```mermaid
flowchart LR
    A[Codex] <-->|MCP| E[Continuity engine]
    C[Claude Code] <-->|MCP| E
    L[Local CLI] <-->|Commands| E
    E <--> D[(SQLite + FTS5)]
    E --> H[Context and handoffs]
```

Continuity preserves structured memory and checkpoints in the project you select. A receiving agent can request a handoff, verify the recorded claims, and continue with the relevant context. Imported and agent-generated claims remain unverified until a human explicitly confirms them.

## Quick start

**Requirements:** Node.js 26.1+ within the 26.x series, npm and Git. No AI provider login is required to run the local demo.

```bash
git clone https://github.com/SonCodeDao/MyHug-Continuity.git
cd MyHug-Continuity
npm ci
npm run demo
```

The demo imports a synthetic session, persists memory across separate CLI processes and produces a scoped handoff.

### Create your own memory

PowerShell example:

```powershell
$env:CONTINUITY_DB = Join-Path $PWD '.continuity\memory.sqlite'
node src/cli.js init
node src/cli.js memory add --project sample --kind constraint --content 'Keep storage local' --source 'human:manual' --confirm-user
node src/cli.js session import --project sample --file examples/session.json
node src/cli.js handoff --project sample
```

Use `node src/cli.js --help` to explore memory history, search, checkpoints, context compilation, integration setup, backups and recovery. The `myhug-continuity` executable is declared for installation from source; a public npm package has not yet been released.

## Agent integrations

Configure Codex and Claude Code to share the same explicitly selected project and database:

```powershell
node src/cli.js integration setup --provider codex --project sample --root . --allow-write --capture
node src/cli.js integration setup --provider claude-code --project sample --root . --allow-write --capture
```

MCP is read-only by default. The optional flags enable unverified writes and structured-summary capture. Setup preserves existing divergent configuration and requires ordinary host trust and approval. Read the [integration guide](docs/integrations.md) before enabling capture.

## Validation

**Current development milestone: v0.2.0**

| Verification | Result |
|---|---|
| Automated tests | 18 passed |
| CI on Windows, Linux and macOS | Passed |
| Real Codex model-driven MCP writes and retrieval | Passed |
| Real Claude Code MCP connection | Connected |
| Provider-labeled SDK and capture-adapter handoffs | Passed |
| Full live Codex → Claude Code → Codex model handoff | Awaiting authenticated Claude Code access |
| Actual host-dispatched Stop hooks | Awaiting host-specific verification |

Reproduce local tests with:

```bash
npm run build
npm run lint
npm run format:check
npm test
npm run benchmark
```

The opt-in live acceptance test requires authenticated access to both providers:

```bash
npm run test:live -- --require-both
```

It reports a blocked run when either provider is unavailable. See the [test methodology and observed results](docs/testing.md) for details.

## Privacy and security

The SQLite database is local and currently plaintext. Encrypted backups use AES-256-GCM and scrypt. Capture is opt-in and restricted to the configured project. The engine includes a limited credential-pattern guard; review what you store and share. See [security and recovery considerations](SECURITY.md).

## Roadmap

- [x] Local memory, scoped search, checkpoints and backup recovery
- [x] Codex and Claude Code MCP integration and structured capture adapters
- [ ] Fully authenticated cross-provider continuity and host-hook validation
- [ ] Evidence-based verification and conflict-resolution workflows
- [ ] Semantic retrieval evaluation
- [ ] Desktop workspace and optional portability improvements

## Documentation

- [Architecture](docs/architecture.md) · [Integration guide](docs/integrations.md)
- [Tests and benchmarks](docs/testing.md) · [Development progress](docs/progress.md)
- [Research](docs/research.md) · [Architecture decision](docs/adr/0001-runtime.md)
- [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [Changelog](CHANGELOG.md)

## License

[Apache License 2.0](LICENSE).

Developed as an open-source project by **SonCodeDao**.
