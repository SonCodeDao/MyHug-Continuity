# Changelog

## Project rename

- Renamed the project to MyHug Continuity, including the repository, package, CLI and MCP identity.
- Preserved compatibility with existing version-1 backups, database paths, environment variables and capture markers from the previous name.

## 0.2.0 — Coding-agent integration

- Project-local Codex and Claude Code MCP setup with explicit opt-in capture and writes; refuses conflicting existing settings.
- Provider-specific provenance, latest-checkpoint handoff and idempotent Stop-event capture of structured summaries.
- Capture scope validation, bounded inputs, obvious-credential guard and rejection of forged confirmation fields.
- Cross-provider adapter and MCP process tests, live Codex source/receiver validation, Claude Code MCP connection validation, and an opt-in model continuity harness.
- Strict live continuity mode detects missing provider authentication before model requests and reports a blocked result without a fixture fallback.

Live Claude model invocation and actual host-dispatched Stop hooks remain unverified.

## 0.1.0 — Initial local development milestone

- SQLite/FTS5 storage, scoped CRUD, history and explicit human confirmation.
- Structured session import, deterministic context compilation, checkpoints and portable handoffs.
- Read-only Git observation, CLI, scoped stdio MCP and backup recovery.
- Windows automated tests, synthetic benchmark, documentation and cross-platform CI configuration.

No public package or release has been published.
