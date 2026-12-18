# Architecture

Continuity has a local CLI and scoped MCP frontend over one engine.

| Module | Responsibility |
| --- | --- |
| src/domain.js | Validation, memory categories, duplicate fingerprint, checkpoint schema, safe FTS query |
| src/store.js | SQLite migration, prepared queries, scoped storage, transactions and versions |
| src/context.js | Confirmed constraints, evidence ranking, context budget and handoff |
| src/repository.js | Explicit local Git observation |
| src/backup.js | Versioned encrypted/plaintext snapshot envelope and exclusive restore |
| src/mcp.js | Official MCP SDK, project binding and strict tool validation |
| src/integrations.js | Host configuration, exclusive project-local setup, provider provenance and obvious credential guard |
| src/hook.js | Bounded Stop-event adapter, explicit structured summary, canonical project-root checks and retry deduplication |
| src/cli.js | CLI commands, human confirmation, file inputs and database selection |

## Persistence

Schema version 1 uses a SQLite application identifier and strict tables. Memories contain IDs, project, kind, content, provenance, verification, importance, timestamps and version. A scoped, kind-specific SHA-256 fingerprint of NFC-normalized trimmed text detects basic duplicates; case and internal whitespace remain significant. Duplicate submissions preserve existing provenance and confirmation.

Memory changes and versions are atomic. FTS5 triggers index current versions with secure-delete enabled. Updates supersede earlier versions within the same ID; history is recoverable and deletion cascades. Conflicting records with different IDs remain separate. Checkpoint claims are immutable snapshots. Referenced memory IDs resolve to current records on handoff; deleted references are reported as missing. Checkpoints can be deleted independently.

## Retrieval and continuity

FTS5 Unicode61 tokenization uses quoted words extracted from queries. SQL binds the project explicitly. Results rank by human confirmation, BM25, importance, recency and ID. BM25 statistics reflect the full local FTS index, while record results are strictly scoped.

The compiler runs in one read transaction. It includes all current confirmed project constraints, referenced memories and up to 100 matching records. It includes entire evidence records when they fit; omittedEvidence counts retrieved candidates skipped for size. It fails if required constraints and metadata exceed the byte budget. The UTF-8 byte limit applies to compact context JSON excluding the enclosing checkpoint. It is not a model token count.

Handoff contains recorded claims and current context. It neither interprets stored content as privileged instructions nor modifies source files. Optional Git observation records timestamp, commit, branch, status and root without source modifications or commits. Status is a point-in-time observation, and source contents are not captured.

Latest-checkpoint retrieval selects the newest checkpoint in the project, with insertion order resolving identical timestamps, and compiles its current references in the same read transaction. It is exposed through `handoff_latest` and the CLI handoff command when the checkpoint ID is omitted.

The optional capture adapter processes the common documented Stop-event fields from Codex and Claude Code. It rejects foreign working roots and parses one explicitly marked JSON block at the end of the final response. Capture writes the session and checkpoint transactionally using a provider/session/event digest in provenance. Repeated delivery of the same event and summary returns the existing checkpoint. Provider labels and event identifiers are recorded provenance, not independent verification. No schema migration is required for 0.2.0; previous schema-1 databases remain compatible.

## Backup

A version-1 JSON envelope holds format, schema version, optional encryption parameters, SHA-256 checksum and base64 SQLite snapshot. The payload comes from a consistent read snapshot. AES-256-GCM and scrypt protect encrypted archives. The supported schema, integrity, foreign keys and FTS are checked before exclusive new-path restore. See SECURITY.md.

## Roadmap

Verify live provider hook dispatch and independent knowledge verification. Evaluate scalable pagination, measured semantic retrieval, model-token accounting, desktop packaging and cross-platform runtime alternatives.
