# Development progress

## 0.1.0 local proof of concept

Implemented and validated on Windows.

- Empty workspace inspected and initialized, Apache-2.0 license, research and ADR added.
- Node 26 SQLite/FTS5 scoped CRUD, revisions, provenance and explicit confirmation implemented.
- Structured import, checkpoints, Git observation, context compiler and portable handoff implemented.
- CLI and official SDK scoped MCP server implemented. Both protocol modes passed.
- Encrypted and explicit plaintext backups restore exclusively to a new path.
- Automated tests, restart demo, synthetic benchmark, lint, formatting and CI configuration added.

See testing.md for observed results.

## Known limitations and next milestone

- Codex configuration parsing was tested using temporary overrides. Real Codex and Claude Code model invocation remain unverified.
- Build opt-in lifecycle capture against actual clients; no automatic private-session discovery.
- Independent fact verification, conflict-resolution workflows, pagination and model-token measurement remain planned.
- Live SQLite is plaintext; encrypted backups are independent. No automatic secret redaction or cross-account ACLs.
- Backup raw snapshots are capped at 128 MiB; publication requires hard links.
- Node SQLite is a release-candidate API. Re-evaluate Rust for standalone packaging and desktop integration.
- Linux/macOS CI, desktop, embeddings and sync are unverified or deferred.

Next milestone: run authorized synthetic Codex and Claude integration workflows, define capture and verification contracts, and compare agent continuity against manual handoffs before extending interfaces.
