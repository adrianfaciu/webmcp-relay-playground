import { WebSocket, WebSocketServer } from 'ws';
import type { Tool } from '@modelcontextprotocol/sdk/types.js';

import { parseRelayMessage } from './protocol.ts';

const INVALID_MESSAGE_CLOSE_CODE = 1008;
const CONNECTION_REJECTED_CLOSE_CODE = 1013;
const MAX_MESSAGE_SIZE_BYTES = 1024 * 1024;

type StartBrowserRelayOptions = {
  host: string;
  port: number;
  onToolsChanged: (tools: Tool[]) => void;
};

export function startBrowserRelay({
  host,
  port,
  onToolsChanged,
}: StartBrowserRelayOptions): WebSocketServer {
  const server = new WebSocketServer({
    host,
    port,
    maxPayload: MAX_MESSAGE_SIZE_BYTES,
    perMessageDeflate: false,
  });

  let activeBrowser: WebSocket | undefined;

  server.on('connection', (browser) => {
    const hasActiveBrowser = activeBrowser !== undefined;

    if (hasActiveBrowser) {
      browser.close(
        CONNECTION_REJECTED_CLOSE_CODE,
        'Only one browser connection is supported',
      );
      return;
    }

    activeBrowser = browser;

    browser.on('message', (data, isBinary) => {
      if (isBinary) {
        browser.close(
          INVALID_MESSAGE_CLOSE_CODE,
          'Binary messages are not supported',
        );
        return;
      }

      try {
        const message = parseRelayMessage(data.toString());
        onToolsChanged(message.tools);
      } catch (error) {
        const isError = error instanceof Error;
        const reason = isError ? error.message : 'Invalid relay message';

        browser.close(INVALID_MESSAGE_CLOSE_CODE, reason);
      }
    });

    browser.once('close', () => {
      const isActiveBrowser = activeBrowser === browser;

      if (!isActiveBrowser) {
        return;
      }

      activeBrowser = undefined;
      onToolsChanged([]);
    });
  });

  return server;
}
