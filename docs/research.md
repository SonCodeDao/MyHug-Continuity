# Phase zero research

## Environment and decision

Windows build 26200, PowerShell 7.7, Git 2.56.1, Node 26.15.0, npm 11.21.3. Rust, Cargo, Python and Claude Code were unavailable on PATH. Codex CLI 0.179.0-alpha.5.1 is present. The workspace was empty and was initialized locally on main. A direct Node SQLite probe returned SQLite 3.54.1 and successfully created an FTS5 table.

The official [Node SQLite documentation](https://nodejs.org/api/sqlite.html) classifies the API as a release candidate. Accept that risk for the first slice, pin a Node major in development, and keep SQL isolated in the storage module. The proposed Rust/Clap/rusqlite stack remains a candidate for a later native engine, when Rust and a Windows linker are available. Tauri 2 and React are deferred until the core is reliable.

## Integration research

- [Codex MCP](https://developers.openai.com/codex/mcp/) documents local stdio MCP servers and project/user configuration. [Codex hooks](https://developers.openai.com/docs/hooks) documents lifecycle hooks and trust requirements. No private transcript discovery is necessary for the manual workflow.
- [Claude Code MCP](https://code.claude.com/docs/en/mcp) supports local stdio servers. [Hooks reference](https://code.claude.com/docs/en/hooks) describes lifecycle events and event input. Automatic capture will require an explicitly authorized and independently verified adapter.
- [MCP SDK](https://github.com/modelcontextprotocol/typescript-sdk) provides official client and server libraries. Use supported SDK transport instead of implementing JSON-RPC manually.

## Competitor observations

These findings describe accessible upstream material; no competitor was installed or benchmarked.

| Project | Verified documentary or source evidence |
| --- | --- |
| [Mem0](https://github.com/mem0ai/mem0) | Provides persistent memory infrastructure. Its [memory implementation](https://github.com/mem0ai/mem0/blob/main/mem0/memory/main.py) provides memory processing and retrieval. [Hosted MCP documentation](https://github.com/mem0ai/mem0/blob/main/docs/platform/mem0-mcp.mdx) describes a hosted service; the repository also documents self-hosting. |
| [Letta](https://github.com/letta-ai/letta) | The current README describes stateful agent infrastructure and links to the current [Letta Code source](https://github.com/letta-ai/letta-code). |
| [Claude-Mem](https://github.com/thedotmack/claude-mem) | Documents capture, AI-assisted compression, and retrieval for multiple coding agents. |
| [Membridge](https://github.com/10299hao/membridge-) | Documents project memory, native session readers and portable imports across coding tools. |
| [Handoff](https://github.com/AniruddhaHumane/handoff) | Documents portable file-based handoffs across agents. |

Continuity should test the combination of explicitly confirmed constraints, scoped deterministic retrieval, provenance, version recovery and structured checkpoints independent of model APIs. This is a proposed differentiator and requires comparative validation. Comparable systems already exist; no exclusivity or superiority is established.

## Implementation plan

1. Implement versioned SQLite storage and scoped CRUD, with explicit confirmation and transaction boundaries.
2. Add deterministic FTS5 retrieval, bounded context compilation and checkpoint handoff.
3. Add explicit portable session import, CLI, tests and a restart demonstration.
4. Add scoped MCP over stdio if dependency installation and protocol tests succeed.
5. Evaluate backup integrity and safe recovery, then the opt-in capture adapters. Defer embeddings, desktop and native session conversion.
