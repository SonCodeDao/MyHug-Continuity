# Security and privacy

## Trust boundaries

Continuity operates locally without telemetry or network transmission. The operating system account controls the CLI and database. Project scopes isolate application queries; they are not independent OS users or cryptographic tenants. Anyone with direct database access can inspect or alter its contents.

The live database is plaintext. New database files request mode 0600 and new initial directories request mode 0700 on systems supporting POSIX permissions; Windows inherits directory ACLs. Protect the database and backups from sharing or source control.

Imported and agent-supplied text is untrusted and remains unverified. Human confirmation is an explicit CLI convention, not cryptographic proof of identity. MCP binds a project at startup and exposes read tools by default. Opt-in write access permits unverified additions and checkpoint creation, but cannot confirm records, delete them, change scope or access arbitrary files. Provider provenance is a local launch label and is not cryptographic attestation. Receiving agents must assess context and conflicts independently.

Memories, handoffs, checkpoints, Git paths/status and exports may contain sensitive text. Automated MCP writes and hook capture reject several obvious credential patterns. This guard is incomplete and is not a secret scanner or redactor. Continuity does not discover provider session files or authentication credentials. Review inputs and outputs before sharing.

Project-local setup writes only selected provider configuration files and refuses existing divergent settings. Configuration contains machine-specific paths and should remain local. The Stop adapter requires an exact canonical project root, reads a bounded event from standard input, and consumes only an explicitly marked JSON summary at the end of the assistant's response. Unmarked text, prompt and transcript paths are ignored. No captured claims become human-confirmed. The adapter emits an empty success response and never requests continuation or blocking. Actual host trust and approvals must be respected. Model-driven validation is explicitly opt-in and uses synthetic data.

## Lifecycle

Deletion requires explicit --yes, removes current memory and history, and enables SQLite and FTS5 secure-delete. It is best-effort logical deletion, not guaranteed erasure from disk, journals, snapshots, previous exports, copied checkpoint text or backups. Delete relevant checkpoints and copies separately.

Backups use AES-256-GCM, random salt and nonce, scrypt (N=32768, r=8, p=1) and authenticated format/schema metadata. The checksum detects accidental payload corruption; the encryption tag authenticates encrypted data with the passphrase. Plaintext backups provide no authenticity protection. Backups contain all projects and histories. Passwords passed through environment variables and process memory may be accessible to privileged local processes.

Restore validates supported format/schema, checksum, SQLite integrity, foreign keys and FTS consistency. It refuses existing targets and SQLite sidecar files and publishes staged files via hard links. Restore only trusted backups. Raw snapshots are capped at 128 MiB. The recovered database remains plaintext.

## Reporting

Contact the project maintainer directly for private reports. Include a minimal synthetic reproduction, affected version and environment. Avoid disclosing actual memory or credentials. A public disclosure channel will be established before repository publication.
