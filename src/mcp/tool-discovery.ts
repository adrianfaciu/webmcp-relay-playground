import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';

import type { ToolRegistry } from '../relay/tool-registry.ts';

export function registerToolDiscovery(
  server: McpServer,
  registry: ToolRegistry,
): void {
  server.server.registerCapabilities({
    tools: {
      listChanged: true,
    },
  });

  server.server.setRequestHandler(ListToolsRequestSchema, () => ({
    tools: registry.list(),
  }));
}
