import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { Store } from '../src/store.js';

for (const mode of ['legacy', { pin: '2026-07-28' }]) {
  test('MCP real stdio client: ' + JSON.stringify(mode), { timeout: 20000 }, async (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'continuity-mcp-'));
    const path = join(dir, 'memory.sqlite');
    const store = new Store(path, { initialize: true });
    const hidden = store.remember('other', {
      kind: 'fact',
      content: 'SQLite secret',
      source: 'test',
    }).memory;
    store.remember(
      'alpha',
      { kind: 'constraint', content: 'Local storage', source: 'human' },
      { confirmed: true },
    );
    store.close();
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    async function connect(write, operation) {
      const client = new Client(
        { name: 'continuity-test', version: '1.0.0' },
        { versionNegotiation: { mode } },
      );
      const args = [resolve('src/cli.js'), 'serve', '--db', path, '--project', 'alpha'];
      if (write) args.push('--allow-write');
      const transport = new StdioClientTransport({
        command: process.execPath,
        args,
        stderr: 'pipe',
      });
      try {
        await client.connect(transport);
        const call = (name, args = {}) => client.callTool({ name, arguments: args });
        await operation(client, call);
      } finally {
        await client.close();
      }
    }
    await connect(false, async (client, call) => {
      const { tools } = await client.listTools();
      assert.equal(tools.length, 7);
      assert.ok(tools.every((tool) => tool.annotations.readOnlyHint));
      const context = await call('context_compile', { query: 'SQLite' });
      assert.equal(JSON.parse(context.content[0].text).userConfirmedConstraints.length, 1);
      assert.equal((await call('memory_show', { id: hidden.id })).isError, true);
      assert.equal(
        (await call('memory_search', { query: 'SQLite', project: 'other' })).isError,
        true,
      );
    });
    await connect(true, async (client, call) => {
      const { tools } = await client.listTools();
      assert.equal(tools.length, 9);
      const invalid = await call('memory_add', {
        kind: 'constraint',
        content: 'Untrusted',
        confirmed: true,
      });
      assert.equal(invalid.isError, true);
      const added = await call('memory_add', { kind: 'decision', content: 'Use FTS5' });
      const memory = JSON.parse(added.content[0].text).memory;
      assert.equal(memory.verification, 'unverified');
      assert.equal(memory.source, 'mcp:agent');
      const created = await call('checkpoint_create', {
        objective: 'SQLite',
        memoryIds: [memory.id],
      });
      const checkpoint = JSON.parse(created.content[0].text);
      const handoff = await call('handoff', { id: checkpoint.id });
      assert.equal(JSON.parse(handoff.content[0].text).context.evidence[0].id, memory.id);
      const latest = await call('handoff_latest');
      assert.equal(JSON.parse(latest.content[0].text).checkpoint.id, checkpoint.id);
    });
  });
}
