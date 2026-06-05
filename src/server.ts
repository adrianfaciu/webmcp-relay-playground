import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  ListToolsRequestSchema,
  type Tool,
} from '@modelcontextprotocol/sdk/types.js';

import { startBrowserRelay } from './relay/browser-relay.ts';

const browserRelayHost = '127.0.0.1';
const browserRelayPort = Number(process.env.WEBMCP_RELAY_PORT ?? 8765);

const server = new McpServer({
  name: 'timjs-webmcp-relay',
  version: '0.1.0',
});

let browserTools: Tool[] = [];

// Browser tools are dynamic JSON definitions, so discovery uses the low-level
// Server API instead of McpServer.registerTool().
server.server.registerCapabilities({
  tools: {
    listChanged: true,
  },
});

server.server.setRequestHandler(ListToolsRequestSchema, () => ({
  tools: browserTools,
}));

const browserRelay = startBrowserRelay({
  host: browserRelayHost,
  port: browserRelayPort,
  onToolsChanged: (tools) => {
    browserTools = tools;
    server.sendToolListChanged();
  },
});

browserRelay.on('listening', () => {
  console.error(
    `Browser relay listening at ws://${browserRelayHost}:${browserRelayPort}`,
  );
});

const transport = new StdioServerTransport();

await server.connect(transport);
