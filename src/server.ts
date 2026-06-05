import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';

import { registerToolDiscovery } from './mcp/tool-discovery.ts';
import { BrowserRelayServer } from './relay/browser-relay-server.ts';
import { ToolRegistry } from './relay/tool-registry.ts';

const browserRelayHost = '127.0.0.1';
const browserRelayPort = Number(process.env.WEBMCP_RELAY_PORT ?? 8765);

const server = new McpServer({
  name: 'timjs-webmcp-relay',
  version: '0.1.0',
});

const toolRegistry = new ToolRegistry();
registerToolDiscovery(server, toolRegistry);

const browserRelay = new BrowserRelayServer({
  host: browserRelayHost,
  port: browserRelayPort,
  registry: toolRegistry,
  onToolsChanged: () => {
    server.sendToolListChanged();
  },
});

await browserRelay.start();
console.error(
  `Browser relay listening at ws://${browserRelayHost}:${browserRelay.port}`,
);

const transport = new StdioServerTransport();

await server.connect(transport);
