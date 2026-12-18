# Coding-agent integration

## Portable handoff

Create a checkpoint or import a deliberately selected, structured session. See [session example](../examples/session.json) (schema version 1, source, up to 100 memories, checkpoint). All imported claims remain unverified. Session inputs are JSON files of up to 1 MiB and imported atomically.

Generate a handoff, review it and give it to a new agent conversation. Ask the receiving agent to verify objectives, constraints and repository state. Native session conversion, private transcript discovery, and automated lifecycle capture are not implemented.

## Codex

See [Codex MCP documentation](https://developers.openai.com/codex/mcp/). After initializing the database, set up a trusted local MCP server in the intended Codex configuration. Use absolute paths.

```toml
[mcp_servers.aionis]
command = "node"
args = ["D:/GITPROJECT/MyHug-Aionis/src/cli.js", "serve", "--project", "sample", "--db", "D:/GITPROJECT/MyHug-Aionis/.aionis/memory.sqlite"]
```

The Codex CLI 0.179.0-alpha.5.1 recognized the expected stdio launch configuration using a temporary command-line override and mcp get. No persistent configuration was changed. A live model turn invoking the tools remains unverified.

## Claude Code

See [Claude Code MCP documentation](https://code.claude.com/docs/en/mcp). A project-local stdio configuration can be placed in the project's approved MCP configuration:

```json
{
  "mcpServers": {
    "aionis": {
      "type": "stdio",
      "command": "node",
      "args": ["D:/GITPROJECT/MyHug-Aionis/src/cli.js", "serve", "--project", "sample", "--db", "D:/GITPROJECT/MyHug-Aionis/.aionis/memory.sqlite"]
    }
  }
}
```

Claude Code was unavailable on PATH. Registration and model-driven invocation remain unverified.

## Tool surface

| Tool | Availability |
| --- | --- |
| memory_search, memory_show | Default |
| context_compile | Default |
| checkpoint_list, checkpoint_show | Default |
| handoff | Default |
| memory_add (unverified only) | Requires --allow-write |
| checkpoint_create (agent claims) | Requires --allow-write |

The official SDK server and client (2.6.0) tested child-process stdio, negotiation, validation, scope isolation, opt-in writes and handoff in legacy and pinned 2026-07-28 protocol modes. No HTTP service is exposed.

## Future capture

[Codex hooks](https://developers.openai.com/docs/hooks) and [Claude Code hooks](https://code.claude.com/docs/en/hooks) are candidates for opt-in capture. Adapters must enforce project/session authorization, avoid credentials and unrelated files, preserve provenance and keep generated claims unverified. Test actual clients before claiming support.
