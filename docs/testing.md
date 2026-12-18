# Testing and benchmarks

Run npm ci, npm run build (JavaScript syntax checking), npm run lint, npm run format:check, npm test, npm run demo, and npm run benchmark. Tests use disposable directories and synthetic data.

## 0.2.0 observed integration results

Windows 10.0.26200, Node 26.15.0, SQLite 3.54.1, Codex CLI 0.179.0-alpha.5.1 and Claude Code 2.1.352 (local validation install).

| Check | Observed result |
| --- | --- |
| Automated suite | 18 passed; 0 failed |
| Build, ESLint, Prettier | Passed |
| Codex actual model read probe (memory_search) | Passed, exact synthetic marker retrieved |
| Codex actual source model (memory_add and checkpoint_create) | Passed, persisted scoped records |
| Fresh Codex actual receiving model (handoff_latest) | Passed, recovered marker, pending work and confirmed constraint |
| Claude Code actual MCP client connection | Connected (mcp get and mcp list, isolated settings) |
| Claude Code authenticated model turn | Unverified; auth status reported no login |
| Codex-shaped and Claude-shaped Stop captures | Passed using independent CLI process fixtures |
| Bidirectional provider-labeled MCP process continuity | Passed using official SDK clients |
| Full Codex-to-Claude-to-Codex model continuity | Unverified, pending authenticated Claude session |
| Actual host-driven Stop event dispatch | Unverified; host trust/approval pending |

The opt-in `npm run test:live` harness uses a fresh synthetic project. The observed run invoked a real Codex source, then used an explicitly labeled Claude-shaped Stop fixture because Claude lacked authentication, and invoked a fresh Codex recipient. The recipient called handoff_latest and recovered the fixture's exact marker, pending work and user-confirmed constraint. Scope isolation passed. The actual model source and receiver reported 44,727 and 33,302 input tokens respectively, with 256 and 140 output tokens. These values include provider prompt and tool overhead and are not a comparative efficiency benchmark. Claude's real MCP connection was checked independently; the Claude fixture is not evidence of a model-driven Claude turn.

### Follow-up authentication attempt

On the Windows validation host, the official Claude Code OAuth login was opened. The available Claude account displayed a Free plan, and Claude Code continued waiting for authorization; `claude auth status` reported no authenticated session. Anthropic's [Claude Code FAQ](https://support.claude.com/en/articles/14554922-claude-code-user-faq) documents paid Claude plans or Console API access as eligible authentication options. No alternative eligible account was available for this test. Thus the live Claude model leg and complete cross-provider model continuity remain blocked by provider entitlement. No purchase or model request was made during this attempt.

For a future required, fully live run, use `npm run test:live -- --require-both`. Strict mode checks both providers' authentication before model requests, exits nonzero with `crossProviderModelContinuity: "blocked"` if either is unavailable, and never substitutes a fixture for a missing provider. The default harness retains the explicitly labeled adapter fallback for development diagnostics.

Observed strict preflight result: exit code 1, `mode: "strict-live"`, Claude model status `blocked`, Codex source and receiver status `not-run`, and `crossProviderModelContinuity: "blocked"`. No model requests or simulated transfer were executed. The complete automated suite was rerun and all 18 tests passed, along with build, lint and formatting checks.

The v0.1.0 hosted CI run completed successfully on the configured Windows, Linux and macOS matrix. The v0.2.0 local suite includes the additional configuration safety, retry, root scope, credential screening and provider-labeled handoff tests. The [v0.2.0 CI run](https://github.com/SonCodeDao/MyHug-Continuity/actions/runs/50238565071) for implementation commit e78b17e completed successfully across all three supported platforms.

## 0.1.0 observed Windows results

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

The CI workflow defines Windows, Linux and macOS jobs; the initial hosted run completed successfully.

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

## Further cross-agent evaluation

The 0.2.0 live harness establishes functional capture and retrieval under the verified conditions above. A larger controlled comparative evaluation remains planned: freeze a repository task and hidden acceptance checks; compare fresh unassisted sessions, human-written summaries/project instructions and Continuity handoffs using the same agent configuration and context budget. Measure preserved constraints, recovered decisions, correct pending work, acceptance-check completion, repeated work, provider tokens, time and resources. Repeat with both authenticated models. Report failures and actual scores.
