# Development progress

## 0.2.0 coding-agent integration

Implemented and validated within the available provider access.

- Provider-labeled MCP launches and latest-checkpoint retrieval shared by Codex and Claude Code.
- Project-local config generation and exclusive setup with optional write tools and structured Stop capture.
- Root-bound, bounded Stop event adapters with idempotent retries, unverified provenance and a conservative credential guard.
- The real Codex client invoked memory_search, memory_add, checkpoint_create and handoff_latest in authenticated synthetic turns. A later fresh turn recovered the expected marker, pending task and confirmed constraint.
- The real Claude Code CLI reported Connected to Continuity over stdio in isolated settings. Its authentication status reported no login; no actual Claude model invocation was performed. The two-way adapter/SDK continuity tests passed.
- Project-local Continuity configuration installed for each host; host project trust/approval is still required. No persistent hook trust bypass was used.
- Local suite: 18 passed, no failures. See testing.md for detailed measured results and the distinction between live model calls and adapter fixtures.

Remaining: authenticate Claude Code and repeat the live cross-provider harness, confirm actual host-dispatched Stop events using normal trust flow, then run comparative continuity benchmarks. Hosted CI for both 0.1.0 and the 0.2.0 implementation commit completed successfully on the Windows, Linux and macOS matrix.

Follow-up: the official Claude Code OAuth flow was opened on the validation host, but the available account had the Free plan and no eligible Claude Code/Console access was available. The live Claude model leg remains blocked. The live continuity harness now supports `--require-both` to fail before model requests when either provider is unauthenticated, preventing a fixture fallback from being mistaken for a required two-provider run.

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

- Codex model invocation and Claude MCP connection have now been verified; a live Claude model invocation and actual host-dispatched Stop events remain unverified.
- Opt-in marked-summary capture adapters are implemented; no automatic private-session discovery.
- Independent fact verification, conflict-resolution workflows, pagination and model-token measurement remain planned.
- Live SQLite is plaintext; encrypted backups are independent. Automated capture has a limited credential-pattern guard; no comprehensive secret redaction or cross-account ACLs.
- Backup raw snapshots are capped at 128 MiB; publication requires hard links.
- Node SQLite is a release-candidate API. Re-evaluate Rust for standalone packaging and desktop integration.
- Desktop, embeddings and sync are deferred.

Next milestone: complete authenticated two-provider model continuity and host lifecycle verification, then compare agent continuity against manual handoffs before extending interfaces.
