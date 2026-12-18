# Testing and benchmarks

Run npm ci, npm run build (JavaScript syntax checking), npm run lint, npm run format:check, npm test, npm run demo, and npm run benchmark. Tests use disposable directories and synthetic data.

## Observed Windows milestone results

Windows 10.0.26200, Node 26.15.0, SQLite 3.54.1.

| Check | Result |
| --- | --- |
| Automated tests | 13 passed; 0 failed |
| Build/syntax, ESLint, Prettier | Passed |
| Independent CLI process demo | Passed |
| Encrypted and explicit plaintext backup/restore | Passed |
| Official SDK stdio MCP client, legacy and 2026-07-28 | Passed |
| Codex CLI temporary configuration parsing | Passed |
| Real Codex/Claude model tool invocation | Unverified |
| npm audit during install | 0 reported vulnerabilities at time of check |

The suite covers persistence, isolation, version restoration, supersession through update, deletion, duplicate detection, conflicting claims and confirmation, byte budgets, malformed import rollback, malformed FTS inputs, Git state, CLI guards, backup integrity and safe restore, and MCP protocol/access controls.

The CI workflow defines Windows, Linux and macOS jobs. Linux/macOS execution and hosted CI remain unverified.

## Synthetic benchmark

One run generated 200 unrelated observations, 8 labeled relevant decisions and 1 human-confirmed constraint in one project, plus an unrelated project. Query: migrationcontinuity. The baseline is all 209 project records as JSON. A static project instructions fixture contains the constraint and objective only. Results:

| Measure | Observed |
| --- | ---: |
| Relevant/expected records | 8 / 8 |
| Total evidence | 8 |
| User constraint and pending work preserved | Yes |
| Compiled context | 2,980 bytes |
| Full project list | 89,532 bytes |
| Static instructions | 73 bytes; 0 detailed facts |
| Handoff | 3,680 bytes |
| Mean of 20 retrievals | 0.460 ms |
| Database | 327,680 bytes |
| Encrypted backup | 437,222 bytes |
| Backup / restore | 93.9 / 92.5 ms |
| Process RSS | 56,209,408 bytes |

These measurements are specific to the synthetic dataset and host. UTF-8 bytes are not model tokens. They do not establish general retrieval accuracy or real-agent improvement.

## Planned cross-agent evaluation

Freeze a reproducible repository task and hidden acceptance checks. Compare a new unassisted session, human-written summary/project instructions and Aionis handoff with the same agent configuration and context budget. Measure constraint preservation, recovered decisions, correct pending work, acceptance-check completion, repeated work, actual provider tokens, time and resources. Repeat with Codex and Claude Code using authorized synthetic sessions. Report failures and actual scores. This evaluation has not been run.
