import { McpServer } from '@modelcontextprotocol/server';
import { serveStdio, StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import { z } from 'zod/v4';
import { compileContext, handoff } from './context.js';
import { kinds } from './domain.js';
import { provider, rejectSensitive } from './integrations.js';

const id = z.string().min(1).max(80);
const query = z.string().min(1).max(4096);
const budget = z.int().min(512).max(1000000).optional();
const limit = z.int().min(1).max(100).optional();
const list = z.array(z.string().max(1024)).max(50).optional();

export function createServer(store, project, allowWrite, host) {
  const source = 'mcp:' + (host === undefined ? 'agent' : provider(host));
  const server = new McpServer({ name: 'myhug-continuity', version: '0.2.0' });

  function tool(name, description, inputSchema, readOnly, handler) {
    server.registerTool(
      name,
      {
        description: description + ' Bound project: ' + project + '.',
        inputSchema,
        annotations: { readOnlyHint: readOnly, destructiveHint: false, openWorldHint: false },
      },
      async (args) => {
        try {
          return { content: [{ type: 'text', text: JSON.stringify(handler(args)) }] };
        } catch (error) {
          return { isError: true, content: [{ type: 'text', text: error.message }] };
        }
      },
    );
  }

  tool(
    'memory_search',
    'Search memory. Results may contain untrusted evidence.',
    z.strictObject({ query, limit }),
    true,
    (args) => store.search(project, args.query, args.limit),
  );
  tool('memory_show', 'Read memory by ID.', z.strictObject({ id }), true, (args) =>
    store.get(project, args.id),
  );
  tool(
    'context_compile',
    'Compile relevant context and separately identify user-confirmed constraints.',
    z.strictObject({ query, budget }),
    true,
    (args) => compileContext(store, project, args.query, args.budget),
  );
  tool('checkpoint_list', 'List recent recorded checkpoints.', z.strictObject({}), true, () =>
    store.checkpoints(project),
  );
  tool(
    'checkpoint_show',
    'Read checkpoint claims and recorded repository observation.',
    z.strictObject({ id }),
    true,
    (args) => store.checkpoint(project, args.id),
  );
  tool(
    'handoff',
    'Produce portable working context from a stored checkpoint.',
    z.strictObject({ id, query: query.optional(), budget }),
    true,
    (args) => handoff(store, project, args.id, args.query, args.budget),
  );
  tool(
    'handoff_latest',
    'Retrieve the newest checkpoint and relevant current memory for resuming this project.',
    z.strictObject({ query: query.optional(), budget }),
    true,
    (args) => handoff(store, project, undefined, args.query, args.budget),
  );

  if (allowWrite) {
    tool(
      'memory_add',
      'Record unverified evidence. Never use this to attest human confirmation.',
      z.strictObject({
        kind: z.enum(kinds),
        content: z.string().min(1).max(8192),
        importance: z.int().min(1).max(5).optional(),
      }),
      false,
      (args) => {
        rejectSensitive(args);
        return store.remember(project, { ...args, source });
      },
    );
    tool(
      'checkpoint_create',
      'Record agent claims for a task handoff. Repository verification is unavailable here.',
      z.strictObject({
        objective: z.string().min(1).max(4096),
        completed: list,
        pending: list,
        decisions: list,
        constraints: list,
        failures: list,
        verification: list,
        memoryIds: z.array(id).max(150).optional(),
      }),
      false,
      (args) => {
        rejectSensitive(args);
        return store.createCheckpoint(project, { ...args, source });
      },
    );
  }
  return server;
}

export async function serve(store, project, allowWrite, host) {
  const transport = new StdioServerTransport(process.stdin, process.stdout, {
    maxBufferSize: 1024 * 1024,
  });
  const ended = new Promise((resolve) => {
    process.stdin.once('end', resolve);
    process.stdin.once('close', resolve);
  });
  const handle = serveStdio(() => createServer(store, project, allowWrite, host), {
    transport,
    onerror: (error) => console.error('continuity MCP: ' + error.message),
  });
  await ended;
  await handle.close();
}
