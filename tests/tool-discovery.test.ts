import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

import { registerToolDiscovery } from '../src/mcp/tool-discovery.ts';
import { ToolRegistry } from '../src/relay/tool-registry.ts';

describe('MCP tool discovery', () => {
  it('returns the browser tool registry from tools/list', async () => {
    const registry = new ToolRegistry();
    registry.replace([
      {
        name: 'add_task',
        description: 'Add a task',
        inputSchema: {
          type: 'object',
          properties: {
            title: { type: 'string' },
          },
          required: ['title'],
        },
      },
    ]);

    const server = new McpServer({
      name: 'test-server',
      version: '0.0.0',
    });
    registerToolDiscovery(server, registry);

    const client = new Client({
      name: 'test-client',
      version: '0.0.0',
    });
    const [clientTransport, serverTransport] =
      InMemoryTransport.createLinkedPair();

    await server.connect(serverTransport);
    await client.connect(clientTransport);

    try {
      const result = await client.listTools();

      assert.deepEqual(result.tools, registry.list());
    } finally {
      await client.close();
      await server.close();
    }
  });
});
