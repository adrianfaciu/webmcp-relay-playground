import { WebSocket, WebSocketServer } from 'ws';
import type { CallToolResult, Tool } from '@modelcontextprotocol/sdk/types.js';

import { parseBrowserMessage, type ToolCallMessage } from './protocol.ts';

const INVALID_MESSAGE_CLOSE_CODE = 1008;
const CONNECTION_REJECTED_CLOSE_CODE = 1013;
const MAX_MESSAGE_SIZE_BYTES = 1024 * 1024;
const DEFAULT_CALL_TIMEOUT_MS = 30_000;

type StartBrowserRelayOptions = {
  host: string;
  port: number;
  onToolsChanged: (tools: Tool[]) => void;
  callTimeoutMs?: number;
};

type PendingCall = {
  resolve: (result: CallToolResult) => void;
  reject: (error: Error) => void;
  timeout: NodeJS.Timeout;
};

export type BrowserRelay = {
  server: WebSocketServer;
  callTool: (
    name: string,
    toolArguments: Record<string, unknown>,
  ) => Promise<CallToolResult>;
};

export function startBrowserRelay({
  host,
  port,
  onToolsChanged,
  callTimeoutMs = DEFAULT_CALL_TIMEOUT_MS,
}: StartBrowserRelayOptions): BrowserRelay {
  const server = new WebSocketServer({
    host,
    port,
    maxPayload: MAX_MESSAGE_SIZE_BYTES,
    perMessageDeflate: false,
  });

  let activeBrowser: WebSocket | undefined;
  const pendingCalls = new Map<string, PendingCall>();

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
        const message = parseBrowserMessage(data.toString());

        if (message.type === 'tools.replace') {
          onToolsChanged(message.tools);
          return;
        }

        const pendingCall = pendingCalls.get(message.id);
        const hasPendingCall = pendingCall !== undefined;

        if (!hasPendingCall) {
          console.error(`Ignoring unknown tool call id: "${message.id}"`);
          return;
        }

        clearTimeout(pendingCall.timeout);
        pendingCalls.delete(message.id);

        if (message.type === 'tool.result') {
          pendingCall.resolve(message.result);
          return;
        }

        pendingCall.reject(new Error(message.error.message));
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

      pendingCalls.forEach((pendingCall) => {
        clearTimeout(pendingCall.timeout);
        pendingCall.reject(new Error('Browser disconnected during tool call'));
      });
      pendingCalls.clear();
    });
  });

  function callTool(
    name: string,
    toolArguments: Record<string, unknown>,
  ): Promise<CallToolResult> {
    const browser = activeBrowser;

    if (!isOpen(browser)) {
      return Promise.reject(new Error('Browser is not connected'));
    }

    const id = crypto.randomUUID();
    const message: ToolCallMessage = {
      type: 'tool.call',
      id,
      name,
      arguments: toolArguments,
    };

    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        pendingCalls.delete(id);
        reject(new Error(`Tool call timed out: "${name}"`));
      }, callTimeoutMs);

      pendingCalls.set(id, {
        resolve,
        reject,
        timeout,
      });

      browser.send(JSON.stringify(message), (error) => {
        if (!error) {
          return;
        }

        clearTimeout(timeout);
        pendingCalls.delete(id);
        reject(error);
      });
    });
  }

  return {
    server,
    callTool,
  };
}

function isOpen(browser: WebSocket | undefined): browser is WebSocket {
  return browser?.readyState === WebSocket.OPEN;
}
