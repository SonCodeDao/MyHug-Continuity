# Coding-agent integration

## Project-local setup

Initialize the selected database and configure both hosts to use the same project scope (PowerShell):

```powershell
$env:CONTINUITY_DB = Join-Path $PWD '.continuity\memory.sqlite'
node src/cli.js init
node src/cli.js integration setup --provider codex --project myhug-continuity --root . --allow-write --capture
node src/cli.js integration setup --provider claude-code --project myhug-continuity --root . --allow-write --capture
```

Choose the intended project root and database. Without `--allow-write`, MCP defaults to read-only. Without `--capture`, no hook is installed. Codex uses `.codex/config.toml` and optional `.codex/hooks.json`. Claude Code uses `.mcp.json` and optional `.claude/settings.local.json`.

Setup validates the existing database, refuses divergent files before creating settings, and uses staged files and hard links for exclusive publication. Identical files are accepted on retry. Use `integration config` with the same arguments to preview and merge settings manually where files already exist. Generated settings contain machine-specific paths; keep them local. This repository ignores them.

## Portable handoff

Create a checkpoint or import a deliberately selected, structured session. See [session example](../examples/session.json) (schema version 1, source, up to 100 memories, checkpoint). All imported claims remain unverified. Session inputs are JSON files of up to 1 MiB and imported atomically.

Generate a handoff, review it and give it to a new agent conversation, or ask the receiving agent to call `handoff_latest` via MCP. `myhug-continuity handoff --project <project>` without a checkpoint ID selects the newest checkpoint. Ask the agent to verify objectives, constraints and repository state. Native session conversion and private transcript discovery are not implemented.

## Codex

See [Codex MCP documentation](https://developers.openai.com/codex/mcp/). After initializing the database, set up a trusted local MCP server in the intended Codex configuration. Use absolute paths.

```toml
[mcp_servers.continuity]
command = "node"
args = ["D:/GITPROJECT/MyHug-Continuity/src/cli.js", "serve", "--project", "sample", "--db", "D:/GITPROJECT/MyHug-Continuity/.continuity/memory.sqlite"]
```

Codex project configuration requires a trusted project. Start Codex in the selected project and use its ordinary trust flow and `/hooks` to review the exact capture command. See [Codex hooks](https://learn.chatgpt.com/docs/hooks).

Codex CLI 0.179.0-alpha.5.1 was authenticated via ChatGPT. Temporary invocation-level configuration was tested in real model turns: Codex wrote unverified memory and a checkpoint through MCP, and a fresh Codex turn recovered its handoff. Project-local configuration was installed, with project trust and hook approval still necessary. No hook trust bypass was used.

## Claude Code

See [Claude Code MCP documentation](https://code.claude.com/docs/en/mcp). A project-local stdio configuration can be placed in the project's approved MCP configuration:

```json
{
  "mcpServers": {
    "continuity": {
      "type": "stdio",
      "command": "node",
      "args": ["D:/GITPROJECT/MyHug-Continuity/src/cli.js", "serve", "--project", "sample", "--db", "D:/GITPROJECT/MyHug-Continuity/.continuity/memory.sqlite"]
    }
  }
}
```

Claude Code 2.1.352 was installed in a project-local validation directory and its real CLI reported the Continuity stdio server Connected using isolated local settings (`mcp get` and `mcp list`). The actual project's configuration is installed and pending host approval. A live Claude model turn has not been verified because the validation host reported no authenticated Claude account. Start Claude Code in the project, authenticate if needed, and approve the project MCP server through its ordinary flow.

## Tool surface

| Tool | Availability |
| --- | --- |
| memory_search, memory_show | Default |
| context_compile | Default |
| checkpoint_list, checkpoint_show | Default |
| handoff, handoff_latest | Default |
| memory_add (unverified only) | Requires --allow-write |
| checkpoint_create (agent claims) | Requires --allow-write |

The official SDK server and client (2.6.0) tested child-process stdio, negotiation, validation, scope isolation, opt-in writes and handoff in legacy and pinned 2026-07-28 protocol modes. Provider-specific launches label new claims `mcp:codex` or `mcp:claude-code`. No HTTP service is exposed.

## Opt-in lifecycle capture

After enabling capture through project-local setup and appropriate host approval, ask the agent to finish meaningful work turns with a visible, explicitly authorized summary:

```continuity-handoff-v1
{
  "objective": "Finish synthetic SQLite retrieval",
  "completed": ["Implemented the memory index"],
  "pending": ["Run retrieval tests"],
  "decisions": ["Use local FTS5"],
  "constraints": ["Keep data local"],
  "failures": [],
  "verification": ["Tests pending"],
  "memories": [{"kind": "decision", "content": "Use local FTS5", "importance": 4}]
}
```

The documented Stop-event adapter for [Codex](https://learn.chatgpt.com/docs/hooks) and [Claude Code](https://code.claude.com/docs/en/hooks) checks the canonical configured root and consumes only one completed summary block at the end of the assistant reply. Objective is required; other fields are optional. Memory claims accept kind, content and importance. Existing scoped memory IDs can be included through memoryIds. Unmarked text, transcript paths and unrelated fields are ignored. Input is bounded to 1 MiB and summaries to 64 KiB. Invalid or possible credential-bearing content is refused. Identical event retries are idempotent; claims remain unverified. Successful hooks return an empty JSON response and never request continuation or blocking.

The event-shaped adapters have been exercised through independent CLI processes. Actual host-dispatched Stop hooks remain unverified pending ordinary host trust. Use MCP writes or manual session import when hooks are not enabled.

## Live validation

```powershell
npm run test:live -- --codex codex --claude claude
```

This explicitly opt-in harness invokes authenticated models on synthetic data. On Windows, supply a real executable path if a CLI name resolves to a batch shim. It uses a disposable database, verifies the Codex source's actual MCP writes, then attempts a Claude model receiver if authenticated, followed by a fresh Codex receiver. When Claude is unavailable or unauthenticated, the harness explicitly substitutes a Claude-shaped adapter fixture and reports model-level cross-provider continuity as unverified. Normal application use and automated tests do not require model access.

For the required live Codex → Claude Code → Codex acceptance test, add `--require-both`. It checks both CLI authentication statuses before any model request and reports a blocked run with a nonzero exit code rather than using a synthetic substitute. Claude Code provider access follows [Anthropic's documented eligibility](https://support.claude.com/en/articles/14554922-claude-code-user-faq); Continuity remains usable without it.

See [testing](testing.md) for observed results.
